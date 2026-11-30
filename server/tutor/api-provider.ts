import Anthropic from '@anthropic-ai/sdk';
import type {
  BetaMessage,
  BetaMessageParam,
  BetaMessageStreamParams,
  BetaRawMessageStreamEvent,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { TutorErrorCode } from '../../src/tutor/protocol';
import type { ProviderChunk, ProviderInput, TutorProvider } from './provider';

/** O que o provedor precisa de um stream: os eventos crus e depois a mensagem final. */
export interface ApiStream extends AsyncIterable<BetaRawMessageStreamEvent> {
  finalMessage(): Promise<FinalMessage>;
}

/** Só o que o tutor lê da mensagem final; a BetaMessage do SDK cabe aqui. */
export interface FinalMessage {
  stop_reason: BetaMessage['stop_reason'];
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number | null;
    cache_read_input_tokens?: number | null;
  };
}

export type StreamFn = (params: BetaMessageStreamParams, signal: AbortSignal) => ApiStream;

/** A Messages API com a chave do ambiente do servidor; sem retries, para uma chave errada falhar uma vez (A07). */
function defaultStream(apiKey: string): StreamFn {
  const client = new Anthropic({ apiKey, maxRetries: 0 });
  return (params, signal) => client.beta.messages.stream(params, { signal });
}

/** Os erros tipados do SDK, do mais específico ao mais geral (FR-16). */
export function apiErrorCode(error: unknown): TutorErrorCode {
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'timeout';
  if (error instanceof Anthropic.APIConnectionError) return 'network';
  if (error instanceof Anthropic.AuthenticationError) return 'auth';
  if (error instanceof Anthropic.PermissionDeniedError) return 'auth';
  if (error instanceof Anthropic.RateLimitError) return 'rate_limit';
  if (error instanceof Anthropic.APIError && (error.status === 529 || error.status === 503)) return 'overloaded';
  return 'unknown';
}

/** O pedido: prompt de sistema em cache, conversa, e a pergunta com o contexto no último turno. */
export function apiParams(input: ProviderInput): BetaMessageStreamParams {
  const messages: BetaMessageParam[] = input.history.map((m) => ({
    role: m.role === 'user' ? 'user' : 'assistant',
    content: m.text,
  }));
  messages.push({ role: 'user', content: input.message });
  return {
    model: input.model,
    max_tokens: 4000,
    system: [{ type: 'text', text: input.system, cache_control: { type: 'ephemeral' } }],
    messages,
    // Dúvidas de aula: respostas curtas, esforço baixo.
    output_config: { effort: 'low' },
    // Numa recusa, a API refaz a vez num modelo de reserva escolhido pela categoria.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  };
}

export function apiProvider(options: { env?: NodeJS.ProcessEnv; stream?: StreamFn } = {}): TutorProvider {
  const env = options.env ?? process.env;
  return {
    id: 'api',
    available: () => Promise.resolve(Boolean(env.ANTHROPIC_API_KEY)),
    async *stream(input, signal): AsyncIterable<ProviderChunk> {
      const key = env.ANTHROPIC_API_KEY;
      if (!key) {
        yield { type: 'error', code: 'auth' };
        return;
      }
      const open = options.stream ?? defaultStream(key);
      try {
        const stream = open(apiParams(input), signal);
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta')
            yield { type: 'delta', text: event.delta.text };
          else yield { type: 'heartbeat' };
        }
        const final = await stream.finalMessage();
        const u = final.usage;
        yield {
          type: 'usage',
          inputTokens: u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
          outputTokens: u.output_tokens,
        };
        if (final.stop_reason === 'refusal') yield { type: 'error', code: 'refusal' };
      } catch (error) {
        if (signal.aborted || error instanceof Anthropic.APIUserAbortError) return;
        yield { type: 'error', code: apiErrorCode(error) };
      }
    },
  };
}
