import type { IncomingHttpHeaders, ServerResponse } from 'node:http';

/**
 * Quem pode chamar o servidor local do tutor. Espelha o guard do system-design-practice
 * (apps/app/server/guard.ts): só a própria página do MLLab, pelo loopback (PRD §12 A01, A02).
 */
export const PREFIX = '/__mllab/';

export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(reason);
  }
}

/** O mínimo de um pedido que o guard lê; um IncomingMessage serve. */
export interface CallerRequest {
  method?: string | undefined;
  url?: string | undefined;
  headers: IncomingHttpHeaders;
  socket: { remoteAddress?: string | undefined };
}

/** Texto seguro para uma linha de log: só ASCII visível, no máximo 200 caracteres. */
export function clean(value: string | undefined): string {
  return (value ?? '-').replace(/[^\x20-\x7e]/g, '?').slice(0, 200);
}

/** Uma linha por pedido recusado: método, caminho, origem e motivo; nunca o corpo (A09). */
export function logRefusal(
  req: CallerRequest,
  refusal: Refusal,
  log: (line: string) => void = console.warn,
): void {
  log(
    `[mllab] recusado ${clean(req.method)} ${clean(req.url)} origem=${clean(req.headers.origin)} ` +
      `host=${clean(req.headers.host)} motivo=${refusal.reason}`,
  );
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const hostsOf = (port: number) => new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
const originsOf = (port: number) => new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);

/**
 * Só o app pode chamar: o par é loopback (cabeçalhos se forjam, o endereço não), o Host é
 * este servidor (DNS rebinding) e um POST traz o Origin do app (CSRF de outra aba gastando a
 * assinatura da pessoa). Um GET precisa ser do mesmo origin também.
 */
export function checkCaller(req: CallerRequest, port: number): void {
  if (!LOOPBACK.has(req.socket.remoteAddress ?? '')) throw new Refusal(403, 'cliente fora do loopback');
  if (!hostsOf(port).has(req.headers.host ?? '')) throw new Refusal(403, 'host não permitido');
  const origin = req.headers.origin;
  const sameOrigin = origin !== undefined && originsOf(port).has(origin);
  if (req.method !== 'GET') {
    if (!sameOrigin) throw new Refusal(403, 'origem não permitida');
    return;
  }
  if (req.headers['sec-fetch-site'] !== 'same-origin' && !sameOrigin)
    throw new Refusal(403, 'origem não permitida');
}

export function checkMethod(req: CallerRequest, ...allowed: ('GET' | 'POST')[]): void {
  if (!allowed.some((m) => m === req.method)) throw new Refusal(405, `método ${clean(req.method)} não permitido`);
}

/** Lê um corpo JSON; recusa outro content-type e o que passar do limite (A02, A06). */
export async function readJsonBody(
  req: AsyncIterable<Buffer | string> & { headers: IncomingHttpHeaders },
  limit: number,
): Promise<string> {
  const type = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') throw new Refusal(415, 'content-type deve ser application/json');
  const tooBig = `corpo passa de ${String(Math.round(limit / 1024))} KB`;
  if (Number(req.headers['content-length'] ?? '0') > limit) throw new Refusal(413, tooBig);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += buf.length;
    if (size > limit) throw new Refusal(413, tooBig);
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export const NO_STORE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE });
  res.end(JSON.stringify(body));
}
