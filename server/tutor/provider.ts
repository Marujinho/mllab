import type { ProviderId, TutorErrorCode, TutorTurn } from '../../src/tutor/protocol';

/** Uma vez de responder: o prompt de sistema estável, a conversa e a pergunta já com o contexto. */
export interface ProviderInput {
  system: string;
  history: readonly TutorTurn[];
  message: string;
  model: string;
}

export type ProviderChunk =
  | { type: 'delta'; text: string }
  /** A montante está viva (pensando, um ping): segura o timer de inatividade, não aparece. */
  | { type: 'heartbeat' }
  | { type: 'usage'; inputTokens: number; outputTokens: number }
  | { type: 'error'; code: TutorErrorCode };

/**
 * Um jeito de chegar ao Claude. Nenhum dá ferramentas ao modelo: o tutor só conversa.
 * Abortar o sinal para a chamada a montante; o stream então termina.
 */
export interface TutorProvider {
  id: ProviderId;
  /** Se este provedor responde agora. Nunca faz uma chamada paga (A07). */
  available(): Promise<boolean>;
  stream(input: ProviderInput, signal: AbortSignal): AsyncIterable<ProviderChunk>;
}

/** Credenciais que o processo filho não herda, para o `claude` usar o login da assinatura (A04). */
export const CREDENTIAL_VARS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN'];

/** As mensagens anteriores como texto, para quem recebe um prompt só. */
export function transcript(history: readonly TutorTurn[]): string {
  if (history.length === 0) return '';
  const lines = history.map((m) => `[${m.role === 'user' ? 'aluno' : 'tutor'}]\n${m.text}`);
  return `<conversa_anterior>\n${lines.join('\n\n')}\n</conversa_anterior>`;
}
