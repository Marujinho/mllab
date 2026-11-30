import type { IncomingMessage, ServerResponse } from 'node:http';
import { LIMITS, type TutorErrorCode, type TutorEvent, type TutorStatus } from '../../src/tutor/protocol';
import { checkCaller, checkMethod, clean, logRefusal, NO_STORE, PREFIX, readJsonBody, Refusal, sendJson } from '../guard';
import { TUTOR_PROMPT } from './prompt';
import type { TutorProvider } from './provider';
import { parseChatRequest, userTurn } from './request';

export interface TutorOptions {
  providers: TutorProvider[];
  model: string;
  /** A porta deste servidor (dev ou preview): o guard só aceita Host e Origin dela. */
  port: () => number;
  /** Sem chunk por este tempo, a resposta é cortada com timeout (NFR-2, A10). */
  idleMs?: number;
  /** Duração máxima de uma resposta, com ou sem sinais de vida. */
  maxMs?: number;
  log?: (line: string) => void;
}

const DEFAULT_IDLE_MS = 60_000;
const DEFAULT_MAX_MS = 180_000;
type Next = (err?: unknown) => void;

/**
 * Middleware Connect para /__mllab/tutor/{status,chat} nos servidores de dev e preview.
 * Espelha server/mentor/chat-route.ts do system-design-practice, só com conversa.
 */
export function createTutorHandler(options: TutorOptions) {
  const log = options.log ?? console.warn;
  const idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
  const maxMs = options.maxMs ?? DEFAULT_MAX_MS;
  /** Uma resposta por vez por provedor (A06). */
  const inFlight = new Set<string>();

  async function status(req: IncomingMessage, res: ServerResponse) {
    checkMethod(req, 'GET');
    const has = async (id: TutorProvider['id']) => (await options.providers.find((p) => p.id === id)?.available()) ?? false;
    const [subscription, api] = await Promise.all([has('subscription'), has('api')]);
    const body: TutorStatus = { subscription, api, model: options.model };
    sendJson(res, 200, body);
  }

  async function chat(req: IncomingMessage, res: ServerResponse) {
    checkMethod(req, 'POST');
    // Ouve o fechamento antes de qualquer await: quem desiste no meio não deixa uma resposta paga rodando (A10).
    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);
    try {
      await answer(req, res, controller);
    } finally {
      res.off('close', onClose);
    }
  }

  async function answer(req: IncomingMessage, res: ServerResponse, controller: AbortController) {
    const raw = await readJsonBody(req, LIMITS.body);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new Refusal(400, 'JSON inválido');
    }
    const request = parseChatRequest(body);
    const provider = options.providers.find((p) => p.id === request.provider);
    if (!provider || !(await provider.available())) throw new Refusal(409, 'provedor indisponível');
    if (inFlight.has(provider.id)) throw new Refusal(409, 'já há uma resposta em andamento');
    // A pessoa já foi embora enquanto conferíamos o pedido: nada a responder.
    if (controller.signal.aborted) return;
    inFlight.add(provider.id);

    const started = Date.now();
    let ttft: number | null = null;
    let tokens = { in: 0, out: 0 };
    let errorCode: TutorErrorCode | null = null;
    const idleState = { timedOut: false };
    let length = 0;
    let idle: NodeJS.Timeout | undefined;
    // Teto total: um provedor que só manda sinais de vida não segura a vaga para sempre.
    const total = setTimeout(() => {
      idleState.timedOut = true;
      controller.abort();
    }, maxMs);
    const armIdle = () => {
      clearTimeout(idle);
      idle = setTimeout(() => {
        idleState.timedOut = true;
        controller.abort();
      }, idleMs);
    };
    const send = (event: TutorEvent) => {
      if (!res.writableEnded && !res.destroyed) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    try {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive', ...NO_STORE });
      res.flushHeaders();
      send({ type: 'start' });
      armIdle();
      const input = {
        system: TUTOR_PROMPT,
        history: request.history,
        message: userTurn(request.context, request.message),
        model: options.model,
      };
      for await (const chunk of provider.stream(input, controller.signal)) {
        armIdle();
        if (chunk.type === 'heartbeat') continue;
        if (chunk.type === 'delta') {
          ttft ??= Date.now() - started;
          // Além do limite a resposta é cortada (NFR-6).
          const piece = chunk.text.slice(0, LIMITS.reply - length);
          length += piece.length;
          if (piece) send({ type: 'delta', text: piece });
          if (piece.length < chunk.text.length) controller.abort();
        } else if (chunk.type === 'usage') {
          tokens = { in: chunk.inputTokens, out: chunk.outputTokens };
        } else {
          errorCode = chunk.code;
          send(chunk);
        }
        if (controller.signal.aborted) break;
      }
      if (idleState.timedOut) {
        errorCode = 'timeout';
        send({ type: 'error', code: 'timeout' });
      }
      send({ type: 'done', interrupted: controller.signal.aborted });
    } catch {
      errorCode = 'unknown';
      send({ type: 'error', code: 'unknown' });
      send({ type: 'done', interrupted: true });
    } finally {
      clearTimeout(idle);
      clearTimeout(total);
      inFlight.delete(provider.id);
      if (!res.writableEnded) res.end();
      const outcome = idleState.timedOut
        ? 'timeout'
        : errorCode !== null
          ? `erro:${errorCode}`
          : controller.signal.aborted
            ? 'interrompido'
            : 'ok';
      // Uma linha por resposta; nunca a pergunta, a resposta, o código nem credenciais (A09).
      log(
        `[mllab] tutor provedor=${provider.id} status=${outcome} ttft_ms=${ttft === null ? '-' : String(ttft)} ` +
          `ms=${String(Date.now() - started)} in=${String(tokens.in)} out=${String(tokens.out)}`,
      );
    }
  }

  return async (req: IncomingMessage, res: ServerResponse, next: Next): Promise<void> => {
    const path = (req.url ?? '').split('?')[0] ?? '';
    if (!path.startsWith(`${PREFIX}tutor/`)) {
      next();
      return;
    }
    try {
      checkCaller(req, options.port());
      if (path === `${PREFIX}tutor/status`) await status(req, res);
      else if (path === `${PREFIX}tutor/chat`) await chat(req, res);
      else throw new Refusal(404, 'rota não existe');
    } catch (error) {
      if (res.headersSent) {
        if (!res.writableEnded) res.end();
        return;
      }
      if (error instanceof Refusal) {
        logRefusal(req, error, log);
        sendJson(res, error.status, { error: error.reason });
        return;
      }
      log(`[mllab] erro interno em ${clean(path)}`);
      sendJson(res, 500, { error: 'erro interno' });
    }
  };
}
