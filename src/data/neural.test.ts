import { describe, expect, it } from 'vitest';
import { NP_ATTACH, NP_EMAILS, NP_RIDE_NET, NP_RIDES } from '../lessons/py/neural';
import {
  activate,
  activationSlope,
  addScaled,
  ATTACH_NET,
  ATTACH_X,
  ATTACH_Y,
  ATTACHMENT_EMAILS,
  attachNet,
  backward,
  bestSingleNeuron,
  CHURN_KIND,
  CHURN_TRAIN,
  CHURN_TRAIN_N,
  CHURN_TRAIN_XY,
  CHURN_VAL,
  CHURN_VAL_XY,
  churnGrid,
  churnInput,
  countCorrect,
  createTrainer,
  DIVERGED_LOSS,
  earlyStopping,
  EMAIL_X,
  EMAIL_Y,
  EMAILS,
  exampleLoss,
  flatten,
  forward,
  generateSubscribers,
  GRID_VALUES,
  initMlp,
  logLoss,
  meanGrad,
  meanLoss,
  neuron,
  neuronZ,
  numericGrad,
  relu,
  RIDE_FOCUS,
  RIDE_KIND,
  RIDE_NET,
  RIDE_X,
  RIDE_Y,
  rideInput,
  RIDES,
  rideTarget,
  sgdStep,
  sigmoid,
  stepFn,
  SUBSCRIBERS,
  trainNeuron,
  TRAIN_SEED,
  trainRides,
  unflatten,
  zerosLike,
  type Mlp,
} from './neural';
import { parkMiller } from './rng';

const maxAbsDiff = (a: Mlp, b: Mlp) => Math.max(...flatten(a).map((v, i) => Math.abs(v - (flatten(b)[i] ?? NaN))));

describe('ativações', () => {
  it('degrau: 0 abaixo de zero, 1 a partir de zero', () => {
    expect(stepFn(-0.001)).toBe(0);
    expect(stepFn(0)).toBe(1);
    expect(stepFn(5)).toBe(1);
    expect(activate('step', -3)).toBe(0);
    expect(activationSlope('step', 2)).toBe(0);
  });

  it('sigmoide: 0,5 em zero, entre 0 e 1, sem NaN nos extremos', () => {
    expect(sigmoid(0)).toBe(0.5);
    expect(sigmoid(2) + sigmoid(-2)).toBeCloseTo(1, 15);
    expect(sigmoid(1000)).toBe(1);
    expect(sigmoid(-1000)).toBe(0);
    expect(Number.isNaN(sigmoid(-1e308))).toBe(false);
    expect(activationSlope('sigmoid', 0)).toBe(0.25);
  });

  it('ReLU: zero para negativos, identidade para positivos', () => {
    expect(relu(-2)).toBe(0);
    expect(relu(0)).toBe(0);
    expect(relu(3.5)).toBe(3.5);
    expect(activate('relu', -1)).toBe(0);
    expect(activationSlope('relu', -1)).toBe(0);
    expect(activationSlope('relu', 0.1)).toBe(1);
  });
});

describe('aula 10: o neurônio do spam', () => {
  it('16 e-mails, 7 spam, features coerentes', () => {
    expect(EMAILS).toHaveLength(16);
    expect(EMAIL_Y.reduce((s, v) => s + v, 0)).toBe(7);
    expect(EMAIL_X.every((x) => x.length === 3 && x[0]! >= 0 && [0, 1].includes(x[1]!) && [0, 1].includes(x[2]!))).toBe(true);
  });

  it('soma ponderada e decisão de um e-mail', () => {
    const pix = EMAIL_X[1] ?? []; // "PIX GRÁTIS": 4 links, isca, desconhecido
    expect(neuronZ(pix, [1, 3, -8], -2.5)).toBeCloseTo(4.5, 12);
    expect(neuron(pix, [1, 3, -8], -2.5)).toBe(1);
    expect(neuron(EMAIL_X[0] ?? [], [1, 3, -8], -2.5)).toBe(0);
    expect(neuron([0, 0, 0], [1, 1, 1], 0, 'sigmoid')).toBe(0.5);
  });

  it('pesos à mão acertam todos; os de partida do laboratório, 14', () => {
    expect(countCorrect(EMAIL_X, EMAIL_Y, [1, 3, -8], -2.5)).toBe(16);
    expect(countCorrect(EMAIL_X, EMAIL_Y, [0.5, 1, -1], -1)).toBe(14);
  });

  it('treinar o neurônio é a regressão logística: o log-loss cai e acerta tudo (bate com o Python)', () => {
    const fit = trainNeuron(EMAIL_X, EMAIL_Y, 300, 0.1);
    expect(fit.history).toHaveLength(301);
    expect(fit.history[0]?.loss).toBeCloseTo(Math.log(2), 12);
    for (let i = 1; i < fit.history.length; i++) expect(fit.history[i]!.loss).toBeLessThan(fit.history[i - 1]!.loss);
    expect(fit.w.map((v) => v.toFixed(3))).toEqual(['0.542', '1.151', '-2.674']);
    expect(fit.b.toFixed(3)).toBe('-1.133');
    expect(fit.history.at(-1)?.correct).toBe(16);
  });

  it('log-loss limita p e é 0 para lista vazia', () => {
    expect(logLoss([], [])).toBe(0);
    expect(logLoss([1], [0])).toBeCloseTo(-Math.log(1e-15), 9);
    expect(logLoss([1, 0], [0.9, 0.2])).toBeCloseTo(-(Math.log(0.9) + Math.log(0.8)) / 2, 12);
  });

  it('caso do anexo: nenhum neurônio sozinho acerta os 8 (busca em grade); dois neurônios e um em cima acertam', () => {
    expect(ATTACHMENT_EMAILS).toHaveLength(8);
    const best = bestSingleNeuron(ATTACH_X, ATTACH_Y, GRID_VALUES);
    expect(GRID_VALUES).toContain(0);
    expect(best.correct).toBe(6);
    // Uma grade mais fina também não passa de 6.
    const fine = Array.from({ length: 81 }, (_, i) => -4 + i * 0.1);
    expect(bestSingleNeuron(ATTACH_X, ATTACH_Y, fine).correct).toBe(6);
    ATTACH_X.forEach((x, i) => expect(attachNet(x).out).toBe(ATTACH_Y[i]));
    expect(ATTACH_NET.hidden).toHaveLength(2);
    expect(attachNet([1, 0]).h).toEqual([1, 0]);
    expect(attachNet([0, 1]).h).toEqual([0, 1]);
  });

  it('busca em grade: no caso separável acha um neurônio perfeito', () => {
    expect(bestSingleNeuron([[0, 0], [1, 1]], [0, 1], [-1, 0, 1]).correct).toBe(2);
  });
});

describe('aula 11: backpropagation no preço da corrida', () => {
  const x = rideInput(RIDES[RIDE_FOCUS]!);
  const y = rideTarget(RIDES[RIDE_FOCUS]!);

  it('12 corridas; a corrida acompanhada é 6 km no pico, R$ 25,30', () => {
    expect(RIDES).toHaveLength(12);
    expect(RIDES[RIDE_FOCUS]).toEqual({ km: 6, peak: 1, price: 25.3 });
    expect(x).toEqual([0.6, 1]);
    expect(y).toBeCloseTo(2.53, 12);
  });

  it('passada para frente com os números da aula', () => {
    const f = forward(RIDE_NET, x, RIDE_KIND);
    expect(f.z1[0]).toBeCloseTo(0.78, 12);
    expect(f.z1[1]).toBeCloseTo(0.74, 12);
    expect(f.h).toEqual(f.z1);
    expect(f.out).toBeCloseTo(2.41, 12); // R$ 24,10
    expect(exampleLoss(f.out, y, RIDE_KIND)).toBeCloseTo(0.0144, 12);
    // 2 km fora do pico: o neurônio 2 fica desligado (ReLU).
    expect(forward(RIDE_NET, rideInput(RIDES[0]!), RIDE_KIND).h[1]).toBe(0);
  });

  it('gradientes da corrida acompanhada (bate com o Python)', () => {
    const b = backward(RIDE_NET, x, y, RIDE_KIND);
    expect(b.dZ2).toBeCloseTo(-0.24, 12);
    expect(b.grad.w2[0]).toBeCloseTo(-0.1872, 12);
    expect(b.grad.w2[1]).toBeCloseTo(-0.1776, 12);
    expect(b.dH[0]).toBeCloseTo(-0.36, 12);
    expect(b.dH[1]).toBeCloseTo(-0.24, 12);
    expect(b.grad.W1[0]?.[0]).toBeCloseTo(-0.216, 12);
    expect(b.grad.W1[0]?.[1]).toBeCloseTo(-0.36, 12);
    expect(b.grad.W1[1]?.[0]).toBeCloseTo(-0.144, 12);
    expect(b.grad.b1[1]).toBeCloseTo(-0.24, 12);
  });

  it('backprop == diferença finita em todas as corridas e no erro médio (tolerância 1e-5)', () => {
    RIDES.forEach((r) => {
      const xi = rideInput(r);
      const yi = rideTarget(r);
      const num = numericGrad((n) => exampleLoss(forward(n, xi, RIDE_KIND).out, yi, RIDE_KIND), RIDE_NET);
      expect(maxAbsDiff(backward(RIDE_NET, xi, yi, RIDE_KIND).grad, num)).toBeLessThan(1e-5);
    });
    const num = numericGrad((n) => meanLoss(n, RIDE_X, RIDE_Y, RIDE_KIND), RIDE_NET);
    expect(maxAbsDiff(meanGrad(RIDE_NET, RIDE_X, RIDE_Y, RIDE_KIND), num)).toBeLessThan(1e-5);
  });

  it('backprop == diferença finita também com sigmoide e log-loss', () => {
    const net = initMlp(3, 2, parkMiller(5));
    const kinds = [CHURN_KIND, { hidden: 'sigmoid', output: 'sigmoid' }] as const;
    for (const kind of kinds) {
      for (const [xi, yi] of [[[0.3, -0.7], 1], [[-0.9, 0.4], 0]] as const) {
        const num = numericGrad((n) => exampleLoss(forward(n, [...xi], kind).out, yi, kind), net);
        expect(maxAbsDiff(backward(net, [...xi], yi, kind).grad, num)).toBeLessThan(1e-5);
      }
    }
  });

  it('um passo com η pequeno reduz o erro; repetir é treinar', () => {
    const before = meanLoss(RIDE_NET, RIDE_X, RIDE_Y, RIDE_KIND);
    const after = meanLoss(sgdStep(RIDE_NET, meanGrad(RIDE_NET, RIDE_X, RIDE_Y, RIDE_KIND), 0.05), RIDE_X, RIDE_Y, RIDE_KIND);
    expect(after).toBeLessThan(before);
    const one = backward(RIDE_NET, x, y, RIDE_KIND);
    const single = sgdStep(RIDE_NET, one.grad, 0.05);
    expect(exampleLoss(forward(single, x, RIDE_KIND).out, y, RIDE_KIND)).toBeLessThan(one.loss);
    const t = trainRides(RIDE_NET, 500, 0.05);
    expect(t.losses).toHaveLength(501);
    expect(t.losses[0]).toBeCloseTo(0.31875, 12);
    expect(t.losses[500]).toBeLessThan(0.01);
    expect(trainRides(RIDE_NET, 500, 0.05).losses).toEqual(t.losses);
  });

  it('flatten/unflatten, zerosLike e addScaled', () => {
    expect(unflatten(flatten(RIDE_NET), RIDE_NET)).toEqual(RIDE_NET);
    expect(flatten(RIDE_NET)).toHaveLength(9);
    expect(flatten(zerosLike(RIDE_NET)).every((v) => v === 0)).toBe(true);
    expect(addScaled(RIDE_NET, RIDE_NET, 1).b2).toBe(1);
  });
});

describe('aula 12: cancelamento de streaming', () => {
  it('200 clientes determinísticos (bate com o Python)', () => {
    expect(SUBSCRIBERS).toHaveLength(200);
    expect(SUBSCRIBERS.filter((s) => s.churn)).toHaveLength(68);
    expect(SUBSCRIBERS.slice(0, 3)).toEqual([
      { hours: 0.9, months: 4, churn: true },
      { hours: 12.4, months: 6, churn: false },
      { hours: 6.2, months: 21, churn: false },
    ]);
    expect(generateSubscribers()).toEqual(SUBSCRIBERS);
    expect(generateSubscribers(0)).toEqual([]);
    for (const s of SUBSCRIBERS) {
      expect(s.hours).toBeGreaterThanOrEqual(0);
      expect(s.hours).toBeLessThanOrEqual(20);
      expect(Number.isInteger(s.months) && s.months >= 1 && s.months <= 36).toBe(true);
    }
    expect(CHURN_TRAIN).toHaveLength(CHURN_TRAIN_N);
    expect(CHURN_TRAIN.length + CHURN_VAL.length).toBe(200);
    expect(CHURN_TRAIN_XY.X[0]).toEqual(churnInput(0.9, 4));
    expect(CHURN_VAL_XY.y).toHaveLength(120);
  });

  it('o histórico tem uma entrada por época e bate com o Python (8 neurônios, η 0,3, lotes de 10)', () => {
    const t = createTrainer({ hidden: 8, lr: 0.3, batch: 10, seed: TRAIN_SEED });
    t.run(100);
    expect(t.diverged).toBe(false);
    expect(t.history).toHaveLength(101);
    expect(t.history.map((h) => h.epoch)).toEqual(Array.from({ length: 101 }, (_, i) => i));
    expect(t.history[0]?.train.toFixed(4)).toBe('0.7632');
    expect(t.history[100]?.train.toFixed(4)).toBe('0.4348');
    expect(t.history[100]?.val.toFixed(4)).toBe('0.4826');
    expect(t.history[100]!.train).toBeLessThan(t.history[0]!.train);
    t.run(5);
    expect(t.history).toHaveLength(106);
  });

  it('com paciência, a melhor época e a rede dela são as da parada antecipada', () => {
    const P = 30;
    const t = createTrainer({ hidden: 8, lr: 0.3, batch: 10, seed: TRAIN_SEED, patience: P });
    const free = createTrainer({ hidden: 8, lr: 0.3, batch: 10, seed: TRAIN_SEED });
    t.run(400);
    free.run(400);
    const es = earlyStopping(
      t.history.map((r) => r.val),
      P,
    );
    expect(t.best.epoch).toBe(es.best);
    expect(t.stoppedAt).toBe(es.stop);
    expect(es.stop).not.toBeNull();
    // Sem paciência, a melhor época pode vir bem depois de quando a parada antecipada pararia.
    expect(free.best.epoch).toBeGreaterThanOrEqual(t.best.epoch);
    expect(free.stoppedAt).toBeNull();
  });

  it('é determinístico', () => {
    const a = createTrainer({ hidden: 4, lr: 0.3, batch: 10, seed: 3 });
    const b = createTrainer({ hidden: 4, lr: 0.3, batch: 10, seed: 3 });
    a.run(20);
    b.run(20);
    expect(a.history).toEqual(b.history);
    expect(a.net).toEqual(b.net);
  });

  it('η alto: estado "divergiu", sem NaN no histórico', () => {
    for (const hidden of [2, 8, 32]) {
      for (const batch of [1, 10, 0]) {
        const t = createTrainer({ hidden, lr: 30, batch, seed: TRAIN_SEED });
        t.run(200);
        expect(t.diverged, `H ${hidden}, lote ${batch}`).toBe(true);
        expect(t.history.length).toBeLessThan(201);
        for (const h of t.history) {
          expect(Number.isFinite(h.train) && Number.isFinite(h.val)).toBe(true);
          expect(h.train).toBeLessThanOrEqual(DIVERGED_LOSS);
        }
        expect(flatten(t.net).every(Number.isFinite)).toBe(true);
        const n = t.history.length;
        t.run(10);
        expect(t.history).toHaveLength(n);
      }
    }
  });

  it('muitos neurônios e muitas épocas: o erro de validação sobe (overfitting); a melhor época fica guardada', () => {
    const big = createTrainer({ hidden: 32, lr: 0.3, batch: 10, seed: TRAIN_SEED });
    big.run(600);
    const h = big.history;
    expect(h.at(-1)!.train).toBeLessThan(0.32);
    expect(h.at(-1)!.val).toBeGreaterThan(h[big.best.epoch]!.val + 0.1);
    expect(Math.min(...h.map((r) => r.val))).toBe(h[big.best.epoch]!.val);
    expect(meanLoss(big.best.net, CHURN_VAL_XY.X, CHURN_VAL_XY.y, CHURN_KIND)).toBeCloseTo(h[big.best.epoch]!.val, 12);
    const small = createTrainer({ hidden: 4, lr: 0.3, batch: 10, seed: TRAIN_SEED });
    small.run(600);
    expect(small.history.at(-1)!.val).toBeLessThan(h.at(-1)!.val);
  });

  it('um neurônio só não aprende a fronteira curva; com 8 já acerta bem mais', () => {
    const one = createTrainer({ hidden: 1, lr: 0.3, batch: 10, seed: TRAIN_SEED });
    const eight = createTrainer({ hidden: 8, lr: 0.3, batch: 10, seed: TRAIN_SEED });
    one.run(200);
    eight.run(200);
    expect(eight.history.at(-1)!.valAcc).toBeGreaterThan(one.history.at(-1)!.valAcc + 0.05);
  });

  it('lote inteiro: um passo por época', () => {
    const t = createTrainer({ hidden: 4, lr: 0.5, batch: 0, seed: 2 });
    t.run(30);
    expect(t.history).toHaveLength(31);
    expect(t.history[30]!.train).toBeLessThan(t.history[0]!.train);
  });

  it('parada antecipada', () => {
    expect(earlyStopping([0.7, 0.5, 0.4, 0.45, 0.41, 0.5, 0.6], 3)).toEqual({ best: 2, stop: 5 });
    expect(earlyStopping([0.7, 0.5, 0.4, 0.3], 2)).toEqual({ best: 3, stop: null });
    expect(earlyStopping([], 5)).toEqual({ best: 0, stop: null });
    expect(earlyStopping([0.5, 0.5, 0.5], 2)).toEqual({ best: 0, stop: 2 });
  });

  it('a grade de decisão cobre horas × meses com probabilidades', () => {
    const t = createTrainer({ hidden: 8, lr: 0.3, batch: 10, seed: TRAIN_SEED });
    const g = churnGrid(t.net, 20, 12);
    expect(g).toHaveLength(240);
    expect(g[0]).toMatchObject({ hours: 0.5, months: 1.5 });
    expect(g.every((c) => c.p >= 0 && c.p <= 1)).toBe(true);
  });

  it('a grade nunca tem NaN, nem com pesos enormes', () => {
    const huge: Mlp = { W1: [[1e308, 0], [1e308, 0]], b1: [0, 0], w2: [1e308, -1e308], b2: 0 };
    expect(churnGrid(huge, 4, 3).every((c) => Number.isFinite(c.p))).toBe(true);
  });
});

describe('paridade com o Python', () => {
  const rows = (src: string, re: RegExp) => [...src.matchAll(re)].map((m) => m.slice(1).map(Number));

  it('e-mails', () => {
    expect(rows(NP_EMAILS, /^ {4}\[(\d+), (\d), (\d)\],$/gm)).toEqual(EMAIL_X);
    expect(/^spam = np\.array\(\[([^\]]*)\]\)/m.exec(NP_EMAILS)?.[1]?.split(', ').map(Number)).toEqual(EMAIL_Y);
    for (const e of EMAILS) expect(NP_EMAILS).toContain(JSON.stringify(e.subject));
  });

  it('e-mails com anexo', () => {
    const xs = /^X = np\.array\(\[(.*)\]\)$/m.exec(NP_ATTACH)?.[1] ?? '';
    expect(rows(xs, /\[(\d), (\d)\]/g)).toEqual(ATTACH_X);
    expect(/^spam = np\.array\(\[([^\]]*)\]\)/m.exec(NP_ATTACH)?.[1]?.split(', ').map(Number)).toEqual(ATTACH_Y);
  });

  it('corridas e pesos de partida', () => {
    const arr = (name: string) =>
      (new RegExp(`^${name} *= np\\.array\\(\\[([^\\]]*)\\]\\)`, 'm').exec(NP_RIDES)?.[1] ?? '').split(', ').map(Number);
    expect(arr('km')).toEqual(RIDES.map((r) => r.km));
    expect(arr('pico')).toEqual(RIDES.map((r) => r.peak));
    expect(arr('preco')).toEqual(RIDES.map((r) => r.price));
    const nums = (NP_RIDE_NET.match(/-?\d+\.\d+/g) ?? []).map(Number);
    expect(nums).toEqual(flatten(RIDE_NET));
  });
});
