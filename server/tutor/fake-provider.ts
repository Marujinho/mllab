import type { ProviderId } from '../../src/tutor/protocol';
import type { ProviderChunk, TutorProvider } from './provider';

/**
 * Um tutor roteirizado, sem rede: MLLAB_TUTOR_FAKE=1 troca os provedores reais por este, para
 * ver o painel funcionar sem gastar nada. Responde ecoando o começo da pergunta.
 */
export function fakeProvider(id: ProviderId, delayMs = 30): TutorProvider {
  const wait = (ms: number, signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      signal.addEventListener('abort', () => {
        clearTimeout(t);
        resolve();
      });
    });
  return {
    id,
    available: () => Promise.resolve(true),
    async *stream(input, signal): AsyncIterable<ProviderChunk> {
      const question = (input.message.split('<pergunta>')[1] ?? input.message).split('</pergunta>')[0]?.trim() ?? '';
      const words = `(tutor de teste) Você perguntou: "${question.slice(0, 80)}". Numa conexão real, aqui viria a explicação.`.split(' ');
      for (const w of words) {
        if (signal.aborted) return;
        await wait(delayMs, signal);
        yield { type: 'delta', text: `${w} ` };
      }
      yield { type: 'usage', inputTokens: 0, outputTokens: words.length };
    },
  };
}
