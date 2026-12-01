import { describe, expect, it } from 'vitest';
import { NP_PAIRS, PD_DATING } from '../lessons/py/dating';
import {
  binRates,
  boundaryX,
  buildPairs,
  commonInterests,
  confusion,
  CONVERSATIONS,
  FEATURES,
  fitLogistic,
  haversineKm,
  honestRule,
  KM,
  leakyRule,
  logLoss,
  logLossGrad,
  MATCH,
  matchRate,
  mseProb,
  PAIRS,
  predictProba,
  PROFILES,
  ruleAccuracy,
  sigmoid,
  SWIPES,
  withinKm,
  type Pair,
  type Profile,
  type Swipe,
} from './dating';

const prof = (id: number, age: number, interests: string[], lat = -23.55, lon = -46.63): Profile => ({
  id,
  name: `P${id}`,
  age,
  district: 'Centro',
  lat,
  lon,
  interests,
});
const pairOf = (over: Partial<Pair>): Pair => ({
  from: 1,
  to: 2,
  fromName: 'A',
  toName: 'B',
  like: false,
  likeBack: null,
  match: false,
  ageDiff: 0,
  km: 0,
  common: 0,
  hour: 0,
  messaged: false,
  ...over,
});

describe('dados', () => {
  it('tem 12 perfis, 48 swipes e ids únicos', () => {
    expect(PROFILES).toHaveLength(12);
    expect(SWIPES).toHaveLength(48);
    expect(new Set(PROFILES.map((p) => p.id)).size).toBe(12);
    expect(new Set(SWIPES.map((s) => `${s.from}>${s.to}`)).size).toBe(48);
  });

  it('o registro está em ordem de hora, com horas de 0 a 23', () => {
    const hours = SWIPES.map((s) => s.hour);
    expect(hours).toEqual([...hours].sort((a, b) => a - b));
    expect(hours.every((h) => Number.isInteger(h) && h >= 0 && h <= 23)).toBe(true);
  });

  it('cada conversa é de um casal com match', () => {
    for (const c of CONVERSATIONS) {
      expect(PAIRS.some((p) => p.from === c.a && p.to === c.b && p.match)).toBe(true);
    }
  });
});

describe('haversineKm', () => {
  it('é zero no mesmo ponto e simétrica', () => {
    const a = { lat: -23.5667, lon: -46.6936 };
    const b = { lat: -23.654, lon: -46.71 };
    expect(haversineKm(a, a)).toBe(0);
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 12);
  });

  it('bate com o numpy (valores calculados em Python)', () => {
    const [ana, bruno, , , , , , , , , larissa, marcos] = PROFILES;
    if (!ana || !bruno || !larissa || !marcos) throw new Error('perfis faltando');
    expect(haversineKm(ana, bruno)).toBeCloseTo(1.4738, 3);
    expect(haversineKm(ana, marcos)).toBeCloseTo(9.8501, 3);
    expect(haversineKm(larissa, marcos)).toBeCloseTo(28.8194, 3);
  });

  it('um grau de latitude dá cerca de 111 km', () => {
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111.19, 1);
  });
});

describe('commonInterests', () => {
  it('conta interesses em comum', () => {
    expect(commonInterests(['música', 'corrida', 'cinema'], ['música', 'cinema', 'culinária'])).toBe(2);
    expect(commonInterests(['yoga'], ['games'])).toBe(0);
  });
  it('lida com listas vazias e repetidos', () => {
    expect(commonInterests([], ['a'])).toBe(0);
    expect(commonInterests([], [])).toBe(0);
    expect(commonInterests(['a', 'a'], ['a'])).toBe(1);
  });
});

describe('buildPairs', () => {
  const ps = [prof(1, 27, ['a', 'b']), prof(2, 29, ['b', 'c']), prof(3, 40, [], -23.6, -46.7)];
  const sws: Swipe[] = [
    { from: 1, to: 2, like: true, hour: 21 },
    { from: 2, to: 1, like: true, hour: 22 },
    { from: 1, to: 3, like: true, hour: 9 },
    { from: 3, to: 1, like: false, hour: 10 },
    { from: 2, to: 3, like: true, hour: 11 },
    { from: 9, to: 1, like: true, hour: 12 },
  ];
  const out = buildPairs(ps, sws, [{ a: 2, b: 1, messages: 5 }]);

  it('uma linha por swipe com perfis conhecidos, na mesma ordem', () => {
    expect(out.map((p) => `${p.from}>${p.to}`)).toEqual(['1>2', '2>1', '1>3', '3>1', '2>3']);
  });

  it('deu_match só com like dos dois lados', () => {
    expect(out.map((p) => p.match)).toEqual([true, true, false, false, false]);
    expect(out.map((p) => p.likeBack)).toEqual([true, true, false, true, null]);
  });

  it('calcula as features', () => {
    const [ab] = out;
    expect(ab?.ageDiff).toBe(2);
    expect(ab?.common).toBe(1);
    expect(ab?.km).toBe(0);
    expect(ab?.hour).toBe(21);
    expect(out[2]?.km).toBe(Math.round(haversineKm(ps[0] ?? prof(0, 0, []), ps[2] ?? prof(0, 0, [])) * 10) / 10);
  });

  it('a conversa vale nos dois sentidos', () => {
    expect(out.map((p) => p.messaged)).toEqual([true, true, false, false, false]);
  });

  it('listas vazias dão tabela vazia', () => {
    expect(buildPairs([], [], [])).toEqual([]);
    expect(buildPairs(ps, [], [])).toEqual([]);
    expect(buildPairs([], sws, [])).toEqual([]);
  });

  it('na base da aula: 48 pares, 8 com match, e mensagens = match (o vazamento)', () => {
    expect(PAIRS).toHaveLength(48);
    expect(PAIRS.filter((p) => p.match)).toHaveLength(8);
    expect(PAIRS.every((p) => p.messaged === p.match)).toBe(true);
    const ana = PAIRS.find((p) => p.fromName === 'Ana' && p.toName === 'Bruno');
    expect(ana).toMatchObject({ match: true, km: 1.5, common: 2, ageDiff: 2, hour: 21 });
  });
});

describe('matchRate', () => {
  it('fração de matches', () => {
    expect(matchRate(PAIRS)).toBeCloseTo(8 / 48, 12);
    expect(matchRate([pairOf({ match: true }), pairOf({})])).toBe(0.5);
  });
  it('lista vazia dá 0', () => {
    expect(matchRate([])).toBe(0);
  });
});

describe('binRates', () => {
  it('faixas [lo, hi): o limite vai para a faixa de cima', () => {
    const ps = [pairOf({ km: 2.9, match: true }), pairOf({ km: 3 }), pairOf({ km: 3, match: true }), pairOf({ km: 50 })];
    const bins = binRates(ps, 'km', [0, 3, 6, Infinity]);
    expect(bins.map((b) => [b.n, b.matches, b.rate])).toEqual([
      [1, 1, 1],
      [2, 1, 0.5],
      [1, 0, 0],
    ]);
  });
  it('faixa vazia tem taxa 0 e valores fora ficam de fora', () => {
    const bins = binRates([pairOf({ km: -1 }), pairOf({ km: 99 })], 'km', [0, 10, 20]);
    expect(bins.every((b) => b.n === 0 && b.rate === 0)).toBe(true);
  });
  it('lista vazia ou um limite só', () => {
    expect(binRates([], 'hour', [0, 12, 24]).map((b) => b.n)).toEqual([0, 0]);
    expect(binRates(PAIRS, 'hour', [0])).toEqual([]);
  });
  it('cada feature da aula cobre todos os 48 pares', () => {
    for (const f of FEATURES) {
      const bins = binRates(PAIRS, f.key, f.edges);
      expect(bins).toHaveLength(f.bins.length);
      expect(bins.reduce((s, b) => s + b.n, 0)).toBe(48);
      expect(bins.reduce((s, b) => s + b.matches, 0)).toBe(8);
    }
  });
  it('interesses em comum separam: nenhum match com menos de 2', () => {
    const f = FEATURES.find((x) => x.key === 'common');
    const bins = binRates(PAIRS, 'common', f?.edges ?? []);
    expect(bins[0]?.matches).toBe(0);
    expect(bins[1]?.matches).toBe(0);
    expect(bins[2]?.matches).toBe(8);
  });
});

describe('regras e amostra', () => {
  it('ruleAccuracy', () => {
    expect(ruleAccuracy(PAIRS, () => false)).toBeCloseTo(40 / 48, 12);
    expect(ruleAccuracy(PAIRS, () => true)).toBeCloseTo(8 / 48, 12);
    expect(ruleAccuracy(PAIRS, leakyRule)).toBe(1);
    expect(ruleAccuracy(PAIRS, honestRule)).toBeCloseTo(42 / 48, 12);
    expect(ruleAccuracy([], () => true)).toBe(0);
  });
  it('withinKm inclui o limite e pode esvaziar', () => {
    const ps = [pairOf({ km: 1 }), pairOf({ km: 5 }), pairOf({ km: 5.1 })];
    expect(withinKm(ps, 5)).toHaveLength(2);
    expect(withinKm(ps, 0)).toHaveLength(0);
    expect(withinKm([], 10)).toEqual([]);
    expect(withinKm(PAIRS, 30)).toHaveLength(48);
  });
});

describe('sigmoid e probabilidades', () => {
  it('valores conhecidos e simetria', () => {
    expect(sigmoid(0)).toBe(0.5);
    expect(sigmoid(2)).toBeCloseTo(0.880797, 6);
    expect(sigmoid(-2) + sigmoid(2)).toBeCloseTo(1, 12);
  });
  it('não estoura nos extremos', () => {
    expect(sigmoid(-1000)).toBe(0);
    expect(sigmoid(1000)).toBe(1);
    expect(Number.isNaN(sigmoid(-800))).toBe(false);
  });
  it('predictProba aplica w·x + b', () => {
    expect(predictProba(-1, 2, [0, 2, 4])).toEqual([sigmoid(2), sigmoid(0), sigmoid(-2)]);
    expect(predictProba(1, 0, [])).toEqual([]);
  });
});

describe('logLoss e mseProb', () => {
  it('valores conhecidos', () => {
    expect(logLoss([1], [0.5])).toBeCloseTo(Math.log(2), 12);
    expect(logLoss([1, 0], [0.9, 0.2])).toBeCloseTo(-(Math.log(0.9) + Math.log(0.8)) / 2, 12);
    expect(mseProb([1, 0], [0.9, 0.2])).toBeCloseTo((0.01 + 0.04) / 2, 12);
  });
  it('p = 0 ou 1 não dá infinito', () => {
    expect(logLoss([1], [1])).toBeCloseTo(0, 12);
    expect(Number.isFinite(logLoss([1], [0]))).toBe(true);
    expect(logLoss([1], [0])).toBeCloseTo(-Math.log(1e-15), 6);
  });
  it('listas vazias dão 0', () => {
    expect(logLoss([], [])).toBe(0);
    expect(mseProb([], [])).toBe(0);
  });
  it('erro confiante pesa mais no log-loss do que no EQM', () => {
    expect(logLoss([1], [0.01])).toBeGreaterThan(4);
    expect(mseProb([1], [0.01])).toBeLessThan(1);
  });
});

describe('fitLogistic', () => {
  const best = fitLogistic(KM, MATCH);
  it('bate com o scikit-learn (LogisticRegression(C=1e6) na distância)', () => {
    expect(best.w).toBeCloseTo(-0.61599, 3);
    expect(best.b).toBeCloseTo(1.3514, 3);
  });
  it('é um mínimo: gradiente perto de zero e menor log-loss que os vizinhos', () => {
    const g = logLossGrad(best.w, best.b, KM, MATCH);
    expect(Math.abs(g.gw)).toBeLessThan(1e-4);
    expect(Math.abs(g.gb)).toBeLessThan(1e-4);
    const at = (w: number, b: number) => logLoss(MATCH, predictProba(w, b, KM));
    const l = at(best.w, best.b);
    for (const [dw, db] of [[0.05, 0], [-0.05, 0], [0, 0.1], [0, -0.1]] as const) {
      expect(at(best.w + dw, best.b + db)).toBeGreaterThan(l);
    }
  });
  it('lista vazia e x constante não quebram', () => {
    expect(fitLogistic([], [])).toEqual({ w: 0, b: 0 });
    const flat = fitLogistic([2, 2, 2, 2], [1, 0, 0, 0]);
    expect(Number.isFinite(flat.w) && Number.isFinite(flat.b)).toBe(true);
    expect(sigmoid(flat.w * 2 + flat.b)).toBeCloseTo(0.25, 3);
  });
  it('logLossGrad de lista vazia é zero', () => {
    expect(logLossGrad(1, 1, [], [])).toEqual({ gw: 0, gb: 0 });
  });
});

describe('confusion', () => {
  const ys = [1, 1, 0, 0];
  const ps = [0.9, 0.4, 0.6, 0.1];
  it('conta acertos e erros com p ≥ limiar', () => {
    expect(confusion(ys, ps, 0.5)).toEqual({ tp: 1, fp: 1, tn: 1, fn: 1, correct: 2 });
  });
  it('empate com o limiar conta como match', () => {
    expect(confusion([1, 0], [0.5, 0.5], 0.5)).toEqual({ tp: 1, fp: 1, tn: 0, fn: 0, correct: 1 });
  });
  it('limiar 0: tudo vira match; limiar 1: só p = 1', () => {
    expect(confusion(ys, ps, 0)).toEqual({ tp: 2, fp: 2, tn: 0, fn: 0, correct: 2 });
    expect(confusion(ys, ps, 1)).toEqual({ tp: 0, fp: 0, tn: 2, fn: 2, correct: 2 });
    expect(confusion([1], [1], 1).tp).toBe(1);
  });
  it('lista vazia', () => {
    expect(confusion([], [], 0.5)).toEqual({ tp: 0, fp: 0, tn: 0, fn: 0, correct: 0 });
  });
  it('na base da aula, com a melhor curva e limiar 50%: 42 de 48', () => {
    const best = fitLogistic(KM, MATCH);
    const c = confusion(MATCH, predictProba(best.w, best.b, KM), 0.5);
    expect(c).toEqual({ tp: 4, fp: 2, tn: 38, fn: 4, correct: 42 });
  });
});

describe('boundaryX', () => {
  it('p(boundaryX) = limiar', () => {
    const x = boundaryX(-0.6, 1.3, 0.3);
    expect(x).not.toBeNull();
    expect(sigmoid(-0.6 * (x ?? 0) + 1.3)).toBeCloseTo(0.3, 12);
    expect(boundaryX(-0.6, 1.2, 0.5)).toBeCloseTo(2, 12);
  });
  it('sem fronteira em limiar 0, 1 ou w = 0', () => {
    expect(boundaryX(-0.6, 1.3, 0)).toBeNull();
    expect(boundaryX(-0.6, 1.3, 1)).toBeNull();
    expect(boundaryX(0, 1.3, 0.5)).toBeNull();
  });
});

describe('o Python usa os mesmos números', () => {
  const arr = (name: string) => {
    const m = new RegExp(`^${name} = np\\.array\\(\\[([^\\]]*)\\]\\)`, 'm').exec(NP_PAIRS);
    return (m?.[1] ?? '').split(',').map((s) => Number(s.trim()));
  };
  it('km, interesses e deu_match batem com PAIRS', () => {
    expect(arr('km')).toEqual(KM);
    expect(arr('interesses')).toEqual(PAIRS.map((p) => p.common));
    expect(arr('deu_match')).toEqual(MATCH);
  });
  it('perfis e swipes do pandas batem com o TS', () => {
    const perfis = [...PD_DATING.matchAll(/^ {4}\((\d+), "([^"]+)", (\d+), "([^"]+)", (-?[\d.]+), (-?[\d.]+), \[([^\]]*)\]\),$/gm)].map(
      (m) => ({
        id: Number(m[1]),
        name: m[2],
        age: Number(m[3]),
        district: m[4],
        lat: Number(m[5]),
        lon: Number(m[6]),
        interests: (m[7] ?? '').split(', ').map((s) => s.slice(1, -1)),
      }),
    );
    expect(perfis).toEqual(PROFILES);
    const swipes = [...PD_DATING.matchAll(/\((\d+), (\d+), (True|False), (\d+)\)/g)].map((m) => ({
      from: Number(m[1]),
      to: Number(m[2]),
      like: m[3] === 'True',
      hour: Number(m[4]),
    }));
    expect(swipes).toEqual(SWIPES);
    const conversas = [...PD_DATING.matchAll(/\((\d+), (\d+), (\d+)\)/g)].map((m) => ({ a: Number(m[1]), b: Number(m[2]), messages: Number(m[3]) }));
    expect(conversas).toEqual(CONVERSATIONS);
  });
});
