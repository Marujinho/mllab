import { describe, expect, it } from 'vitest';
import { buildContext, copyPrompt, errorMessage, outputText, trimHistory } from './context';
import { setLiveCode, setLiveOutput, getLive } from './live';
import { LIMITS, type TutorTurn } from './protocol';

const base = {
  moduleTitle: 'Classificação',
  lessonTitle: 'Regressão logística',
  step: 2,
  stepTitle: 'Medindo: log-loss',
  stepText: '  O log-loss pune   \n  certezas erradas. ',
  code: 'p = sigmoide(z)\nprint(p)',
  output: 'NameError: sigmoide',
};

describe('buildContext', () => {
  it('leva aula, passo, texto, código e saída (FR-11)', () => {
    const c = buildContext(base);
    expect(c).toEqual({
      module: 'Classificação',
      lesson: 'Regressão logística',
      step: 2,
      stepTitle: 'Medindo: log-loss',
      stepText: 'O log-loss pune\n  certezas erradas.',
      code: base.code,
      output: base.output,
    });
  });

  it('respeita os limites: começo do código, fim da saída', () => {
    const c = buildContext({ ...base, code: 'a'.repeat(LIMITS.code + 50), output: `${'x'.repeat(LIMITS.output)}ERRO`, step: -3 });
    expect(c.code).toHaveLength(LIMITS.code);
    expect(c.code.endsWith('…')).toBe(true);
    expect(c.output).toHaveLength(LIMITS.output);
    expect(c.output.endsWith('ERRO')).toBe(true);
    expect(c.step).toBe(0);
  });
});

describe('trimHistory', () => {
  it('fica com as últimas trocas, sem vazias, cada uma no limite (FR-19)', () => {
    const turns: TutorTurn[] = Array.from({ length: LIMITS.history + 4 }, (_, i) => ({
      role: i % 2 ? 'tutor' : 'user',
      text: `m${String(i)}`,
    }));
    const t = trimHistory([...turns, { role: 'tutor', text: '  ' }]);
    expect(t).toHaveLength(LIMITS.history);
    expect(t.at(-1)?.text).toBe(`m${String(LIMITS.history + 3)}`);
    expect(trimHistory([{ role: 'user', text: 'y'.repeat(LIMITS.historyText + 9) }])[0]?.text).toHaveLength(LIMITS.historyText);
    expect(trimHistory([])).toEqual([]);
  });

  it('corta as mais antigas para a soma caber no total', () => {
    const turns: TutorTurn[] = Array.from({ length: 10 }, (_, i) => ({ role: 'tutor', text: `${String(i)}`.padEnd(LIMITS.historyText, '.') }));
    const t = trimHistory(turns);
    expect(t.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(LIMITS.historyTotal);
    expect(t.at(-1)?.text.startsWith('9')).toBe(true);
    expect(t).toHaveLength(Math.floor(LIMITS.historyTotal / LIMITS.historyText));
  });
});

describe('copyPrompt', () => {
  it('monta uma pergunta para colar em qualquer chat (FR-18)', () => {
    const p = copyPrompt(buildContext(base), 'por que deu NameError?');
    expect(p).toContain('Aula: Regressão logística');
    expect(p).toContain('Passo 3: Medindo: log-loss');
    expect(p).toContain('```python\np = sigmoide(z)');
    expect(p).toContain('NameError: sigmoide');
    expect(p).toContain('Minha dúvida: por que deu NameError?');
  });

  it('sem código nem pergunta ainda funciona', () => {
    const p = copyPrompt(buildContext({ ...base, code: '', output: '' }), '');
    expect(p).not.toContain('```');
    expect(p).toContain('(escreva aqui)');
  });
});

describe('outputText', () => {
  it('saída, depois o erro; parado tem aviso', () => {
    expect(outputText({ out: [{ err: false, text: 'a' }, { err: true, text: 'b' }], error: 'Erro', images: [] })).toBe('a\nb\nErro');
    expect(outputText({ out: [], error: null, images: [] })).toBe('');
    expect(outputText({ out: [], error: null, images: [], stopped: true })).toContain('parado');
  });
});

describe('errorMessage', () => {
  it('tem mensagem em português para cada código', () => {
    for (const code of ['auth', 'rate_limit', 'overloaded', 'timeout', 'network', 'refusal', 'unknown', 'server', 'busy', 'offline'] as const)
      expect(errorMessage(code).length).toBeGreaterThan(10);
    expect(errorMessage('auth')).toContain('claude');
  });
});

describe('live', () => {
  it('guarda código e saída por passo', () => {
    expect(getLive('k/0')).toBeUndefined();
    setLiveCode('k/0', 'print(1)');
    expect(getLive('k/0')).toEqual({ code: 'print(1)', output: '' });
    setLiveOutput('k/0', 'print(1)', '1');
    setLiveCode('k/0', 'print(2)');
    expect(getLive('k/0')).toEqual({ code: 'print(2)', output: '1' });
  });
});
