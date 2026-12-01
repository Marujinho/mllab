import { describe, expect, it } from 'vitest';
import { PY_MESSAGES } from '../lessons/py/l17';
import {
  MAX_CHARS,
  MESSAGES,
  MODEL,
  TEST,
  TRAIN,
  TRAIN_SIZE,
  accuracy,
  countOf,
  explain,
  fit,
  fromLogs,
  oneWord,
  predict,
  prior,
  tokenize,
  topWords,
  wordProb,
  type Message,
} from './bayes';

const msg = (text: string, scam: boolean): Message => ({ text, scam });

describe('dados das mensagens', () => {
  it('48 mensagens: 40 de treino e 8 de teste, metade golpe em cada', () => {
    expect(MESSAGES).toHaveLength(48);
    expect(TRAIN).toHaveLength(TRAIN_SIZE);
    expect(TEST).toHaveLength(8);
    expect(TRAIN.filter((m) => m.scam)).toHaveLength(20);
    expect(TEST.filter((m) => m.scam)).toHaveLength(4);
    expect(MESSAGES.every((m) => m.text.length <= MAX_CHARS)).toBe(true);
  });

  it('o Python da aula tem exatamente as mesmas mensagens', () => {
    const rows = [...PY_MESSAGES.matchAll(/^ {4}\((".*"), ([01])\),$/gm)].map((m) => ({
      text: JSON.parse(m[1] ?? '""') as string,
      scam: m[2] === '1',
    }));
    expect(rows).toEqual(MESSAGES);
    expect(PY_MESSAGES).toContain(`df.iloc[:${TRAIN_SIZE}]`);
  });
});

describe('tokenize', () => {
  it('minúsculas, sem acento, pontuação separa', () => {
    expect(tokenize('Oi MÃE, troquei de número!')).toEqual(['oi', 'mae', 'troquei', 'de', 'numero']);
    expect(tokenize('Atenção: CLIQUE já!!!')).toEqual(['atencao', 'clique', 'ja']);
    expect(tokenize('guarda-chuva, pão...ônibus')).toEqual(['guarda', 'chuva', 'pao', 'onibus']);
  });

  it('palavras de 1 letra e símbolos ficam de fora, números ficam', () => {
    expect(tokenize('é a o e 😀 ?! R$ 50 pix2')).toEqual(['50', 'pix2']);
    expect(tokenize('')).toEqual([]);
    expect(tokenize('   ,.;  ')).toEqual([]);
  });

  it('texto longo é cortado em MAX_CHARS', () => {
    const long = 'pix '.repeat(200);
    expect(tokenize(long)).toHaveLength(MAX_CHARS / 4);
  });

  it('HTML digitado vira só palavras', () => {
    expect(tokenize('<script>alert("x")</script>')).toEqual(['script', 'alert', 'script']);
  });
});

describe('contagem e Laplace', () => {
  it('conta palavras por classe e o vocabulário em ordem alfabética', () => {
    const m = fit([msg('pix pix link', true), msg('oi pix', false)]);
    expect(m.vocab).toEqual(['link', 'oi', 'pix']);
    expect(countOf(m, 'pix', 'scam')).toBe(2);
    expect(countOf(m, 'oi', 'scam')).toBe(0);
    expect(m.totals).toEqual({ scam: 3, normal: 2 });
    expect(m.docs).toEqual({ scam: 1, normal: 1 });
    expect(prior(m, 'scam')).toBe(0.5);
  });

  it('Laplace: (contagem + 1) / (total + V), nunca zero', () => {
    const m = fit([msg('pix pix link', true), msg('oi pix', false)]);
    expect(wordProb(m, 'pix', 'scam')).toBeCloseTo(3 / 6);
    expect(wordProb(m, 'oi', 'scam')).toBeCloseTo(1 / 6);
    expect(wordProb(m, 'oi', 'scam', 0)).toBe(0);
    const sum = m.vocab.reduce((s, w) => s + wordProb(m, w, 'normal'), 0);
    expect(sum).toBeCloseTo(1, 12);
  });

  it('modelo vazio não gera NaN', () => {
    const m = fit([]);
    expect(prior(m, 'scam')).toBe(0.5);
    expect(wordProb(m, 'pix', 'scam')).toBe(0);
    expect(explain(m, 'pix').pScam).toBeCloseTo(0.5);
    expect(accuracy(m, [])).toBeNaN();
  });

  it('dados da aula: link 7 × 1, clique só em golpe', () => {
    expect(countOf(MODEL, 'link', 'scam')).toBe(7);
    expect(countOf(MODEL, 'link', 'normal')).toBe(1);
    expect(countOf(MODEL, 'clique', 'normal')).toBe(0);
    expect(MODEL.totals).toEqual({ scam: 176, normal: 130 });
    expect(MODEL.vocab).toHaveLength(172);
    expect(topWords(MODEL, 4)).toEqual(['de', 'no', 'link', 'pix']);
  });
});

describe('regra de Bayes com uma palavra', () => {
  it('link: 83,8% de golpe', () => {
    const o = oneWord(MODEL, 'link');
    expect(o.prior).toBe(0.5);
    expect(o.pScam).toBeCloseTo(7 / 176);
    expect(o.posterior).toBeCloseTo(0.838, 3);
  });

  it('sem suavização, palavra de uma classe só dá 100% ou 0%', () => {
    expect(oneWord(MODEL, 'clique').posterior).toBe(1);
    expect(oneWord(MODEL, 'reuniao').posterior).toBe(0);
    expect(oneWord(MODEL, 'xyzzy').posterior).toBeNull();
  });
});

describe('explain', () => {
  it('as duas classes somam 1', () => {
    for (const m of MESSAGES) {
      const e = explain(MODEL, m.text);
      const p = e.pScam ?? NaN;
      expect(p + (1 - p)).toBe(1);
      expect(Number.isFinite(p)).toBe(true);
      const { scam, normal } = e.logScore;
      const ps = Math.exp(scam ?? NaN);
      const pn = Math.exp(normal ?? NaN);
      expect(ps / (ps + pn) + pn / (ps + pn)).toBeCloseTo(1, 12);
      expect(ps / (ps + pn)).toBeCloseTo(p, 12);
    }
  });

  it('palavra nunca vista é ignorada e a conta fica finita', () => {
    const e = explain(MODEL, 'xyzzy blorft');
    expect(e.rows).toEqual([]);
    expect(e.unknown).toEqual(['xyzzy', 'blorft']);
    expect(e.pScam).toBe(0.5);
  });

  it('mensagem vazia devolve a chance a priori', () => {
    const e = explain(MODEL, '');
    expect(e.rows).toEqual([]);
    expect(e.pScam).toBe(0.5);
    expect(e.logScore.scam).toBeCloseTo(Math.log(0.5));
  });

  it('palavra vista numa classe só não zera a outra (Laplace)', () => {
    const e = explain(MODEL, 'clique na reunião');
    expect(e.rows.every((r) => r.pScam > 0 && r.pNormal > 0 && Number.isFinite(r.logRatio ?? NaN))).toBe(true);
    expect(Number.isFinite(e.pScam ?? NaN)).toBe(true);
  });

  it('sem Laplace (α = 0): zera uma classe ou as duas, sem NaN', () => {
    expect(explain(MODEL, 'clique no link', 0).pScam).toBe(1);
    expect(explain(MODEL, 'reunião amanhã', 0).pScam).toBe(0);
    const both = explain(MODEL, 'clique na reunião', 0);
    expect(both.logScore).toEqual({ scam: null, normal: null });
    expect(both.pScam).toBeNull();
    expect(both.rows.find((r) => r.word === 'clique')?.logRatio).toBeNull();
  });

  it('mensagem enorme não estoura (log)', () => {
    const e = explain(MODEL, 'clique '.repeat(100));
    expect(e.rows).toHaveLength(MAX_CHARS / 7 | 0);
    expect(e.pScam).toBeGreaterThan(0.99);
    expect(e.pScam).toBeLessThanOrEqual(1);
    expect(fromLogs(-1e6, 0)).toBe(0);
    expect(fromLogs(0, -1e6)).toBe(1);
  });

  it('repetir uma palavra conta de novo', () => {
    expect(explain(MODEL, 'pix pix').rows).toHaveLength(2);
  });
});

describe('paridade com o MultinomialNB do scikit-learn', () => {
  // predict_proba(...)[:, 1] de CountVectorizer(strip_accents="unicode") + MultinomialNB(alpha=1)
  // treinado em df.iloc[:40] (conferido rodando o Python da aula).
  const SKLEARN = [
    0.9057542709377636, 0.30260521042084165, 0.9618724021507181, 0.7523131672597867, 0.9959216204698251,
    0.22093102604404774, 0.9984917354900187, 0.5784980952209269,
  ];

  it('as 8 mensagens de teste dão as mesmas chances', () => {
    TEST.forEach((m, i) => expect(explain(MODEL, m.text).pScam).toBeCloseTo(SKLEARN[i] ?? NaN, 12));
  });

  it('a mensagem do passo 3 do Python', () => {
    expect(explain(MODEL, 'oi mãe, meu número novo é este, me manda um pix').pScam).toBeCloseTo(0.9990908094188717, 12);
    expect(explain(MODEL, 'segue o link da reunião').pScam).toBeCloseTo(0.08636400012140957, 12);
  });

  it('acerto no teste: 75%, como o modelo.score do Python', () => {
    expect(accuracy(MODEL, TEST)).toBe(0.75);
    expect(predict(MODEL, 'o médico remarcou a consulta para quinta')).toBe(true);
    expect(predict(MODEL, '')).toBe(false);
  });
});
