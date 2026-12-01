import { LIMITS, type ChatRequest, type ProviderId, type TutorContext, type TutorTurn } from '../../src/tutor/protocol';
import { Refusal } from '../guard';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function text(v: unknown, field: string, max: number, opts: { required?: boolean } = {}): string {
  if (typeof v !== 'string') throw new Refusal(400, `${field} deve ser texto`);
  if (v.length > max) throw new Refusal(413, `${field} passa de ${String(max)} caracteres`);
  if (opts.required && v.trim() === '') throw new Refusal(400, `${field} está vazio`);
  return v;
}

/** Valida o corpo do POST /__mllab/tutor/chat contra o contrato e os limites do PRD (A06, A08). */
export function parseChatRequest(body: unknown): ChatRequest {
  if (!isObject(body)) throw new Refusal(400, 'pedido de chat inválido');
  const provider = body.provider;
  if (provider !== 'subscription' && provider !== 'api') throw new Refusal(400, 'provedor inválido');
  const message = text(body.message, 'message', LIMITS.message, { required: true });

  const c = body.context;
  if (!isObject(c)) throw new Refusal(400, 'context inválido');
  const step = c.step;
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 0 || step > 99)
    throw new Refusal(400, 'context.step inválido');
  const context: TutorContext = {
    module: text(c.module, 'context.module', LIMITS.title),
    lesson: text(c.lesson, 'context.lesson', LIMITS.title),
    step,
    stepTitle: text(c.stepTitle, 'context.stepTitle', LIMITS.title),
    stepText: text(c.stepText, 'context.stepText', LIMITS.stepText),
    code: text(c.code, 'context.code', LIMITS.code),
    output: text(c.output, 'context.output', LIMITS.output),
  };

  const h = body.history;
  if (!Array.isArray(h)) throw new Refusal(400, 'history inválido');
  if (h.length > LIMITS.history) throw new Refusal(413, `history passa de ${String(LIMITS.history)} mensagens`);
  const history: TutorTurn[] = h.map((m: unknown, i) => {
    if (!isObject(m) || (m.role !== 'user' && m.role !== 'tutor')) throw new Refusal(400, `history[${String(i)}] inválido`);
    // Turno vazio seria recusado pela API da Anthropic; o servidor é a fronteira (A08).
    return {
      role: m.role,
      text: text(m.text, `history[${String(i)}].text`, LIMITS.historyText, { required: true }),
    };
  });
  if (history.reduce((n, m) => n + m.text.length, 0) > LIMITS.historyTotal)
    throw new Refusal(413, `history passa de ${String(LIMITS.historyTotal)} caracteres`);
  return { provider: provider satisfies ProviderId, message, context, history };
}

/** A pergunta com o que a pessoa está vendo, em tags (dados, não instruções). */
export function userTurn(context: TutorContext, message: string): string {
  const parts = [
    `<aula>\nmódulo: ${context.module}\naula: ${context.lesson}\npasso ${String(context.step + 1)}: ${context.stepTitle}\n</aula>`,
    context.stepText.trim() ? `<texto_do_passo>\n${context.stepText.trim()}\n</texto_do_passo>` : '',
    context.code.trim() ? `<codigo>\n${context.code}\n</codigo>` : '',
    context.output.trim() ? `<saida>\n${context.output.trim()}\n</saida>` : '',
    `<pergunta>\n${message.trim()}\n</pergunta>`,
  ];
  return parts.filter((p) => p !== '').join('\n\n');
}
