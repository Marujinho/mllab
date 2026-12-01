/**
 * Módulo 05: redes neurais. Aula 10, um neurônio filtrando spam de e-mail; aula 11, uma rede
 * 2→2→1 que prevê o preço de uma corrida por app; aula 12, uma rede 2→H→1 treinada em mini-lotes
 * para prever cancelamento de assinatura de streaming. Tudo aqui é cálculo puro, sem React; o
 * Python das aulas é gerado destes mesmos dados (src/lessons/py/neural.ts) ou do mesmo sorteio.
 */
import { parkMiller, round, type Rng } from './rng';

// ---------------------------------------------------------------------------------------------
// Ativações

export type Activation = 'step' | 'sigmoid' | 'relu';

/** Degrau: 1 se z ≥ 0, senão 0. */
export const stepFn = (z: number): number => (z >= 0 ? 1 : 0);

/** Sigmoide 1 / (1 + e^−z), sem estourar para |z| grande. */
export function sigmoid(z: number): number {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const e = Math.exp(z);
  return e / (1 + e);
}

/** ReLU: max(0, z). */
export const relu = (z: number): number => (z > 0 ? z : 0);

export function activate(kind: Activation, z: number): number {
  return kind === 'step' ? stepFn(z) : kind === 'sigmoid' ? sigmoid(z) : relu(z);
}

/** A inclinação da ativação em z (o degrau é plano em todo lugar, exceto no salto). */
export function activationSlope(kind: Activation, z: number): number {
  if (kind === 'step') return 0;
  if (kind === 'sigmoid') {
    const s = sigmoid(z);
    return s * (1 - s);
  }
  return z > 0 ? 1 : 0;
}

// ---------------------------------------------------------------------------------------------
// Aula 10: um neurônio que filtra spam

export interface Email {
  subject: string;
  from: string;
  /** Quantos links o e-mail tem. */
  links: number;
  /** 1 se o texto tem "grátis", "pix" ou "urgente". */
  bait: 0 | 1;
  /** 1 se o remetente está nos seus contatos. */
  contact: 0 | 1;
  spam: boolean;
}

const em = (subject: string, from: string, links: number, bait: 0 | 1, contact: 0 | 1, spam: boolean): Email => ({
  subject,
  from,
  links,
  bait,
  contact,
  spam,
});

/** 16 e-mails de uma caixa de entrada simulada, como a de um Gmail. */
export const EMAILS: Email[] = [
  em('Reunião de amanhã às 10h', 'ana.souza@empresa.com.br', 0, 0, 1, false),
  em('PIX GRÁTIS: resgate R$ 500 agora', 'premio@resgate-ja.top', 4, 1, 0, true),
  em('Fotos do churrasco', 'tio.carlos@gmail.com', 1, 0, 1, false),
  em('Sua fatura de novembro chegou', 'faturas@seubanco.com.br', 2, 0, 0, false),
  em('URGENTE: sua conta será bloqueada', 'suporte@banco-seguranca.net', 3, 1, 0, true),
  em('Frete grátis só hoje!', 'ofertas@loja-relampago.shop', 6, 1, 0, true),
  em('Ganhe um celular respondendo a pesquisa', 'pesquisa@ganhe-premios.xyz', 3, 0, 0, true),
  em('Re: orçamento da reforma', 'marcos.pedreiro@hotmail.com', 0, 0, 1, false),
  em('Vagas de estágio desta semana', 'noticias@faculdade.edu.br', 7, 0, 1, false),
  em('Seu código de verificação: 482913', 'no-reply@app.com.br', 0, 0, 0, false),
  em('Me faz um pix urgente? Te devolvo amanhã', 'mae.silva@gmail.com', 0, 1, 1, false),
  em('Você foi sorteado! Clique para receber', 'sorteio@promo-brasil.club', 5, 0, 0, true),
  em('Boleto do condomínio: dezembro', 'administracao@condominio.com.br', 1, 0, 1, false),
  em('Curso grátis de investimentos', 'contato@enriqueca.online', 3, 1, 0, true),
  em('Convite: aniversário da Júlia', 'julia.m@gmail.com', 1, 0, 1, false),
  em('Empréstimo aprovado sem consulta', 'credito@facil-ja.com', 4, 0, 0, true),
];

/** As features de cada e-mail na ordem [links, isca, contato]. */
export const EMAIL_X: number[][] = EMAILS.map((e) => [e.links, e.bait, e.contact]);
export const EMAIL_Y: number[] = EMAILS.map((e) => (e.spam ? 1 : 0));
export const EMAIL_FEATURES = ['nº de links', '"grátis", "pix" ou "urgente"', 'remetente nos contatos'];

/** A soma ponderada z = w·x + b. */
export function neuronZ(x: number[], w: number[], b: number): number {
  let z = b;
  for (let j = 0; j < x.length; j++) z += (w[j] ?? 0) * (x[j] ?? 0);
  return z;
}

/** A saída do neurônio: a ativação da soma ponderada. */
export function neuron(x: number[], w: number[], b: number, act: Activation = 'step'): number {
  return activate(act, neuronZ(x, w, b));
}

/** Quantas linhas o neurônio acerta, decidindo "spam" quando z ≥ 0. */
export function countCorrect(X: number[][], y: number[], w: number[], b: number): number {
  let c = 0;
  X.forEach((x, i) => {
    if (stepFn(neuronZ(x, w, b)) === y[i]) c++;
  });
  return c;
}

/** Log-loss médio, com p limitado a [1e-15, 1 − 1e-15] (como o scikit-learn). */
export function logLoss(y: number[], p: number[]): number {
  if (y.length === 0) return 0;
  let s = 0;
  y.forEach((yi, i) => {
    const pi = Math.min(1 - 1e-15, Math.max(1e-15, p[i] ?? 0.5));
    s += yi === 1 ? -Math.log(pi) : -Math.log(1 - pi);
  });
  return s / y.length;
}

export interface NeuronFit {
  w: number[];
  b: number;
  /** Log-loss e acertos depois de cada época (o índice 0 é antes de treinar). */
  history: { loss: number; correct: number }[];
}

/**
 * Treina um neurônio sigmoide com gradiente descendente no log-loss (o lote inteiro a cada
 * passo): é exatamente a regressão logística da aula 6. Começa com pesos e viés zero.
 */
export function trainNeuron(X: number[][], y: number[], epochs: number, lr: number): NeuronFit {
  const d = X[0]?.length ?? 0;
  const w = Array.from({ length: d }, () => 0);
  let b = 0;
  const n = X.length;
  const snap = () => ({
    loss: logLoss(
      y,
      X.map((x) => sigmoid(neuronZ(x, w, b))),
    ),
    correct: countCorrect(X, y, w, b),
  });
  const history = [snap()];
  for (let e = 0; e < epochs && n > 0; e++) {
    const gw = Array.from({ length: d }, () => 0);
    let gb = 0;
    X.forEach((x, i) => {
      const err = sigmoid(neuronZ(x, w, b)) - (y[i] ?? 0);
      for (let j = 0; j < d; j++) gw[j] = (gw[j] ?? 0) + err * (x[j] ?? 0);
      gb += err;
    });
    for (let j = 0; j < d; j++) w[j] = (w[j] ?? 0) - (lr * (gw[j] ?? 0)) / n;
    b -= (lr * gb) / n;
    history.push(snap());
  }
  return { w, b, history };
}

/** O caso que uma reta não separa: anexo de verdade vs. anexo prometido. */
export interface AttachmentEmail {
  subject: string;
  from: string;
  /** 1 se o e-mail tem um arquivo anexado. */
  attached: 0 | 1;
  /** 1 se o texto fala de anexo ("segue em anexo"). */
  mentions: 0 | 1;
  /** O que está anexado ou o que o texto oferece no lugar. */
  note: string;
  spam: boolean;
}

const at = (subject: string, from: string, attached: 0 | 1, mentions: 0 | 1, note: string, spam: boolean): AttachmentEmail => ({
  subject,
  from,
  attached,
  mentions,
  note,
  spam,
});

export const ATTACHMENT_EMAILS: AttachmentEmail[] = [
  at('Relatório de vendas de outubro', 'paula@empresa.com.br', 1, 1, '"segue em anexo" + relatorio.pdf', false),
  at('Contrato do aluguel', 'imobiliaria@casabela.com.br', 1, 1, '"o contrato vai em anexo" + contrato.pdf', false),
  at('Almoço na sexta?', 'rafa.lima@gmail.com', 0, 0, 'só texto', false),
  at('Treino mudou para as 19h', 'professor.treino@gmail.com', 0, 0, 'só texto', false),
  at('(sem assunto)', 'joao.p8123@outlook.com', 1, 0, 'texto vazio + fatura.zip', true),
  at('Olá', 'atendimento@nf-digital.info', 1, 0, '"veja" + documento.exe', true),
  at('Segue seu boleto em anexo', 'cobranca@pagamentos-online.top', 0, 1, '"em anexo", mas só um link "baixe aqui"', true),
  at('Nota fiscal em anexo', 'nfe@emissor-notas.click', 0, 1, '"em anexo", mas só um link "abrir nota"', true),
];

export const ATTACH_X: number[][] = ATTACHMENT_EMAILS.map((e) => [e.attached, e.mentions]);
export const ATTACH_Y: number[] = ATTACHMENT_EMAILS.map((e) => (e.spam ? 1 : 0));

export interface GridBest {
  correct: number;
  w: number[];
  b: number;
}

/** Procura, numa grade de pesos e viés, o neurônio de degrau que mais acerta. */
export function bestSingleNeuron(X: number[][], y: number[], values: number[]): GridBest {
  let best: GridBest = { correct: -1, w: [], b: 0 };
  const d = X[0]?.length ?? 0;
  const combos = (k: number): number[][] => (k === 0 ? [[]] : combos(k - 1).flatMap((c) => values.map((v) => [...c, v])));
  for (const c of combos(d + 1)) {
    const w = c.slice(0, d);
    const b = c[d] ?? 0;
    const correct = countCorrect(X, y, w, b);
    if (correct > best.correct) best = { correct, w, b };
  }
  return best;
}

/** Os valores da grade da busca: de −3 a 3, de 0,25 em 0,25. */
export const GRID_VALUES = Array.from({ length: 25 }, (_, i) => -3 + i * 0.25);

/**
 * Dois neurônios escondidos e um em cima, com pesos escolhidos à mão:
 * h1 = "anexo calado" (tem anexo e não fala dele), h2 = "anexo prometido" (fala e não tem),
 * spam = h1 OU h2.
 */
export const ATTACH_NET = {
  hidden: [
    { name: 'anexo calado', w: [1, -1], b: -0.5 },
    { name: 'anexo prometido', w: [-1, 1], b: -0.5 },
  ],
  out: { w: [1, 1], b: -0.5 },
};

export function attachNet(x: number[]): { h: number[]; out: number } {
  const h = ATTACH_NET.hidden.map((n) => neuron(x, n.w, n.b, 'step'));
  return { h, out: neuron(h, ATTACH_NET.out.w, ATTACH_NET.out.b, 'step') };
}

// ---------------------------------------------------------------------------------------------
// Rede de uma camada escondida: D entradas → H neurônios → 1 saída

export interface Mlp {
  /** W1[i][j]: peso da entrada j no neurônio escondido i. */
  W1: number[][];
  b1: number[];
  /** w2[i]: peso do neurônio escondido i na saída. */
  w2: number[];
  b2: number;
}

export interface MlpKind {
  hidden: Activation;
  /** 'linear' com erro quadrático (preço); 'sigmoid' com log-loss (sim ou não). */
  output: 'linear' | 'sigmoid';
}

export interface Forward {
  z1: number[];
  h: number[];
  z2: number;
  out: number;
}

export function forward(net: Mlp, x: number[], kind: MlpKind): Forward {
  const z1 = net.W1.map((row, i) => neuronZ(x, row, net.b1[i] ?? 0));
  const h = z1.map((z) => activate(kind.hidden, z));
  const z2 = neuronZ(h, net.w2, net.b2);
  return { z1, h, z2, out: kind.output === 'linear' ? z2 : sigmoid(z2) };
}

/** O erro de um exemplo: (ŷ − y)² na saída linear; log-loss na sigmoide. */
export function exampleLoss(out: number, y: number, kind: MlpKind): number {
  if (kind.output === 'linear') return (out - y) ** 2;
  const p = Math.min(1 - 1e-15, Math.max(1e-15, out));
  return y === 1 ? -Math.log(p) : -Math.log(1 - p);
}

export interface Backward {
  fwd: Forward;
  loss: number;
  /** ∂erro/∂z2: quanto o erro muda com a soma da saída. */
  dZ2: number;
  /** ∂erro/∂h[i]: a culpa que chega em cada neurônio escondido. */
  dH: number[];
  /** ∂erro/∂z1[i]: a culpa depois de passar pela ativação. */
  dZ1: number[];
  grad: Mlp;
}

/** A passada para trás (backpropagation) de um exemplo: o gradiente de cada peso. */
export function backward(net: Mlp, x: number[], y: number, kind: MlpKind): Backward {
  const fwd = forward(net, x, kind);
  const loss = exampleLoss(fwd.out, y, kind);
  // Saída linear + (ŷ − y)²: ∂erro/∂ŷ = 2(ŷ − y). Sigmoide + log-loss: ∂erro/∂z2 = p − y.
  const dZ2 = kind.output === 'linear' ? 2 * (fwd.out - y) : fwd.out - y;
  const w2 = fwd.h.map((h) => dZ2 * h);
  const dH = net.w2.map((w) => dZ2 * w);
  const dZ1 = dH.map((d, i) => d * activationSlope(kind.hidden, fwd.z1[i] ?? 0));
  const W1 = dZ1.map((d) => x.map((xj) => d * xj));
  return { fwd, loss, dZ2, dH, dZ1, grad: { W1, b1: [...dZ1], w2, b2: dZ2 } };
}

export const zerosLike = (net: Mlp): Mlp => ({
  W1: net.W1.map((r) => r.map(() => 0)),
  b1: net.b1.map(() => 0),
  w2: net.w2.map(() => 0),
  b2: 0,
});

/** net + k·g, peso a peso. */
export function addScaled(net: Mlp, g: Mlp, k: number): Mlp {
  return {
    W1: net.W1.map((r, i) => r.map((v, j) => v + k * (g.W1[i]?.[j] ?? 0))),
    b1: net.b1.map((v, i) => v + k * (g.b1[i] ?? 0)),
    w2: net.w2.map((v, i) => v + k * (g.w2[i] ?? 0)),
    b2: net.b2 + k * g.b2,
  };
}

/** Erro médio num conjunto de exemplos. */
export function meanLoss(net: Mlp, X: number[][], y: number[], kind: MlpKind): number {
  if (X.length === 0) return 0;
  let s = 0;
  X.forEach((x, i) => {
    s += exampleLoss(forward(net, x, kind).out, y[i] ?? 0, kind);
  });
  return s / X.length;
}

/** O gradiente do erro médio: a média dos gradientes de cada exemplo. */
export function meanGrad(net: Mlp, X: number[][], y: number[], kind: MlpKind): Mlp {
  let g = zerosLike(net);
  X.forEach((x, i) => {
    g = addScaled(g, backward(net, x, y[i] ?? 0, kind).grad, 1);
  });
  return X.length === 0 ? g : addScaled(zerosLike(net), g, 1 / X.length);
}

/** Um passo de gradiente descendente: cada peso anda −η · gradiente. */
export const sgdStep = (net: Mlp, grad: Mlp, lr: number): Mlp => addScaled(net, grad, -lr);

/** Os pesos numa lista só, na ordem W1 (linha a linha), b1, w2, b2. */
export function flatten(net: Mlp): number[] {
  return [...net.W1.flat(), ...net.b1, ...net.w2, net.b2];
}

/** O inverso de flatten, com a forma de `like`. */
export function unflatten(v: number[], like: Mlp): Mlp {
  let k = 0;
  const take = () => v[k++] ?? 0;
  return {
    W1: like.W1.map((r) => r.map(take)),
    b1: like.b1.map(take),
    w2: like.w2.map(take),
    b2: take(),
  };
}

/** Gradiente por diferença finita central, peso a peso: a conferência do backprop. */
export function numericGrad(f: (net: Mlp) => number, net: Mlp, eps = 1e-5): Mlp {
  const v = flatten(net);
  const g = v.map((_, k) => {
    const up = [...v];
    const dn = [...v];
    up[k] = (up[k] ?? 0) + eps;
    dn[k] = (dn[k] ?? 0) - eps;
    return (f(unflatten(up, net)) - f(unflatten(dn, net))) / (2 * eps);
  });
  return unflatten(g, net);
}

// ---------------------------------------------------------------------------------------------
// Aula 11: preço de corrida por app, com tarifa dinâmica no pico

export interface Ride {
  km: number;
  /** 1 = horário de pico (tarifa dinâmica), 0 = fora do pico. */
  peak: 0 | 1;
  /** Preço cobrado, em R$. */
  price: number;
}

const ride = (km: number, peak: 0 | 1, price: number): Ride => ({ km, peak, price });

/** 12 corridas simuladas, como as de um app tipo Uber ou 99. No pico, o preço sobe e o km pesa mais. */
export const RIDES: Ride[] = [
  ride(2, 0, 8.9),
  ride(4, 0, 12.4),
  ride(6, 0, 15.6),
  ride(9, 0, 21.5),
  ride(12, 0, 26.3),
  ride(15, 0, 32.4),
  ride(2, 1, 13.5),
  ride(4, 1, 19.8),
  ride(6, 1, 25.3),
  ride(9, 1, 33.6),
  ride(12, 1, 42.9),
  ride(15, 1, 51.0),
];

export const RIDE_KIND: MlpKind = { hidden: 'relu', output: 'linear' };

/** As entradas da rede em números amigáveis: dezenas de km e pico (0 ou 1). */
export const rideInput = (r: Ride): number[] => [r.km / 10, r.peak];
/** O alvo em dezenas de reais: R$ 25,30 vira 2,53. */
export const rideTarget = (r: Ride): number => r.price / 10;
export const RIDE_X = RIDES.map(rideInput);
export const RIDE_Y = RIDES.map(rideTarget);

/** Os pesos de partida da rede 2→2→1 (escolhidos à mão para as contas ficarem legíveis). */
export const RIDE_NET: Mlp = {
  W1: [
    [0.8, 0.2],
    [0.4, 1.0],
  ],
  b1: [0.1, -0.5],
  w2: [1.5, 1.0],
  b2: 0.5,
};

/** A corrida que a aula acompanha número a número: 6 km no pico, R$ 25,30. */
export const RIDE_FOCUS = 8;

/** Treina a rede da corrida com gradiente descendente no erro médio das 12 corridas. */
export function trainRides(net: Mlp, steps: number, lr: number): { net: Mlp; losses: number[] } {
  let cur = net;
  const losses = [meanLoss(cur, RIDE_X, RIDE_Y, RIDE_KIND)];
  for (let s = 0; s < steps; s++) {
    cur = sgdStep(cur, meanGrad(cur, RIDE_X, RIDE_Y, RIDE_KIND), lr);
    losses.push(meanLoss(cur, RIDE_X, RIDE_Y, RIDE_KIND));
  }
  return { net: cur, losses };
}

// ---------------------------------------------------------------------------------------------
// Aula 12: cancelamento de assinatura de streaming

export interface Subscriber {
  /** Horas assistidas por semana (0 a 20, com uma casa). */
  hours: number;
  /** Meses de assinatura (1 a 36). */
  months: number;
  churn: boolean;
}

export const CHURN_SEED = 2024;
export const CHURN_N = 200;
/** Fração de rótulos trocados: gente que cancela (ou fica) sem seguir o padrão. */
export const CHURN_NOISE = 0.1;
/** Os primeiros 80 clientes treinam; os 120 últimos são a validação (pouco treino: o overfitting aparece). */
export const CHURN_TRAIN_N = 80;
/** A semente dos pesos iniciais e do embaralhamento no laboratório e no Python. */
export const TRAIN_SEED = 1;

/**
 * Clientes simulados: quem assiste pouco E assina há pouco tempo cancela (dentro de uma elipse
 * perto da origem: uma fronteira curva); 10% fogem do padrão. Mesmo gerador em Python.
 */
export function generateSubscribers(n = CHURN_N, seed = CHURN_SEED): Subscriber[] {
  const g = parkMiller(seed);
  const out: Subscriber[] = [];
  for (let i = 0; i < n; i++) {
    const hours = round(20 * g.next(), 1);
    const months = 1 + Math.floor(36 * g.next());
    // Quase não assiste (e mais ainda se é novo): esqueceu que assinava.
    const a = hours / 5;
    const c = months / 30;
    // Novato que maratonou: assinou para ver uma série, viu tudo e foi embora.
    const d = (hours - 17) / 5;
    const e = months / 10;
    let churn = a * a + c * c < 1 || d * d + e * e < 1;
    if (g.next() < CHURN_NOISE) churn = !churn;
    out.push({ hours, months, churn });
  }
  return out;
}

export const SUBSCRIBERS: Subscriber[] = generateSubscribers();
export const CHURN_TRAIN = SUBSCRIBERS.slice(0, CHURN_TRAIN_N);
export const CHURN_VAL = SUBSCRIBERS.slice(CHURN_TRAIN_N);

/** Escala fixa para a rede: horas e meses viram números de −1 a 1. */
export const churnInput = (hours: number, months: number): number[] => [hours / 10 - 1, months / 18 - 1];
const toXY = (rows: Subscriber[]) => ({
  X: rows.map((r) => churnInput(r.hours, r.months)),
  y: rows.map((r) => (r.churn ? 1 : 0)),
});
export const CHURN_TRAIN_XY = toXY(CHURN_TRAIN);
export const CHURN_VAL_XY = toXY(CHURN_VAL);

export const CHURN_KIND: MlpKind = { hidden: 'relu', output: 'sigmoid' };

/** Pesos iniciais sorteados: W1 ~ normal, w2 ~ normal/√H, vieses zero. W1 linha a linha, depois w2. */
export function initMlp(hidden: number, inputs: number, g: Rng): Mlp {
  const W1 = Array.from({ length: hidden }, () => Array.from({ length: inputs }, () => g.normal()));
  const s = 1 / Math.sqrt(hidden);
  const w2 = Array.from({ length: hidden }, () => g.normal() * s);
  return { W1, b1: W1.map(() => 0), w2, b2: 0 };
}

export interface TrainConfig {
  hidden: number;
  lr: number;
  /** Tamanho do mini-lote (0 ou ≥ n = o lote inteiro). */
  batch: number;
  seed: number;
  /**
   * Paciência da parada antecipada: com ela, `best` para de mudar quando passam tantas épocas sem
   * melhorar a validação (a mesma regra de `earlyStopping`). Sem ela, `best` é o mínimo de todas.
   */
  patience?: number;
}

export interface EpochRecord {
  epoch: number;
  train: number;
  val: number;
  trainAcc: number;
  valAcc: number;
}

/** Acima disto o erro de treino é muito pior que chutar 50%: o treino divergiu. */
export const DIVERGED_LOSS = 5;

export interface Trainer {
  readonly config: TrainConfig;
  readonly net: Mlp;
  /** O histórico, uma entrada por época treinada (a entrada 0 é antes de treinar). */
  readonly history: readonly EpochRecord[];
  readonly diverged: boolean;
  /**
   * A época com o menor erro de validação até agora (ou até a parada antecipada, se houver
   * paciência), e a rede daquele momento.
   */
  readonly best: { epoch: number; net: Mlp };
  /** A época em que a parada antecipada pararia, ou null se ainda não parou (ou sem paciência). */
  readonly stoppedAt: number | null;
  /** Treina mais k épocas (para de vez se divergir). */
  run(k: number): void;
}

const accuracyOf = (net: Mlp, X: number[][], y: number[]) =>
  X.length === 0 ? 0 : X.filter((x, i) => (forward(net, x, CHURN_KIND).out >= 0.5 ? 1 : 0) === y[i]).length / X.length;

const finite = (net: Mlp) => flatten(net).every(Number.isFinite);

/**
 * Um treino em mini-lotes nos clientes de streaming. A cada época os clientes de treino são
 * embaralhados (Fisher–Yates com o mesmo sorteio dos pesos) e percorridos em lotes; cada lote
 * dá um passo de gradiente descendente. Valores não finitos ou erro enorme viram `diverged`,
 * nunca NaN no histórico.
 */
export function createTrainer(
  config: TrainConfig,
  train: { X: number[][]; y: number[] } = CHURN_TRAIN_XY,
  val: { X: number[][]; y: number[] } = CHURN_VAL_XY,
): Trainer {
  const g = parkMiller(config.seed);
  let net = initMlp(config.hidden, train.X[0]?.length ?? 2, g);
  let diverged = false;
  const n = train.X.length;
  const bs = config.batch <= 0 || config.batch >= n ? n : Math.floor(config.batch);
  const order = Array.from({ length: n }, (_, i) => i);
  const record = (epoch: number): EpochRecord => ({
    epoch,
    train: meanLoss(net, train.X, train.y, CHURN_KIND),
    val: meanLoss(net, val.X, val.y, CHURN_KIND),
    trainAcc: accuracyOf(net, train.X, train.y),
    valAcc: accuracyOf(net, val.X, val.y),
  });
  const history: EpochRecord[] = [record(0)];
  let best = { epoch: 0, net };
  let stoppedAt: number | null = null;

  const epochOnce = () => {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(g.next() * (i + 1));
      const a = order[i] ?? 0;
      order[i] = order[j] ?? 0;
      order[j] = a;
    }
    let next = net;
    for (let s = 0; s < n; s += bs) {
      const idx = order.slice(s, s + bs);
      const grad = meanGrad(
        next,
        idx.map((k) => train.X[k] ?? []),
        idx.map((k) => train.y[k] ?? 0),
        CHURN_KIND,
      );
      next = sgdStep(next, grad, config.lr);
      if (!finite(next)) return false;
    }
    net = next;
    const r = record(history.length);
    if (!Number.isFinite(r.train) || !Number.isFinite(r.val) || r.train > DIVERGED_LOSS) return false;
    history.push(r);
    if (stoppedAt === null) {
      if (r.val < (history[best.epoch]?.val ?? Infinity)) best = { epoch: r.epoch, net };
      else if (config.patience !== undefined && r.epoch - best.epoch >= config.patience) stoppedAt = r.epoch;
    }
    return true;
  };

  return {
    config,
    get net() {
      return net;
    },
    get history() {
      return history;
    },
    get diverged() {
      return diverged;
    },
    get best() {
      return best;
    },
    get stoppedAt() {
      return stoppedAt;
    },
    run(k: number) {
      for (let e = 0; e < k && !diverged; e++) if (!epochOnce()) diverged = true;
    },
  };
}

/**
 * Parada antecipada: a época de menor erro de validação, e a época em que o treino teria parado
 * (a primeira com `patience` épocas seguidas sem melhorar o melhor). null se não parou.
 */
export function earlyStopping(val: readonly number[], patience: number): { best: number; stop: number | null } {
  let best = 0;
  for (let i = 1; i < val.length; i++) {
    if ((val[i] ?? Infinity) < (val[best] ?? Infinity)) best = i;
    else if (i - best >= patience) return { best, stop: i };
  }
  return { best, stop: null };
}

/** P(cancela) numa grade de horas × meses, para pintar a região de decisão. */
export function churnGrid(net: Mlp, cols: number, rows: number): { hours: number; months: number; p: number }[] {
  const out: { hours: number; months: number; p: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const hours = (20 * (c + 0.5)) / cols;
      const months = (36 * (r + 0.5)) / rows;
      const p = forward(net, churnInput(hours, months), CHURN_KIND).out;
      // Pesos enormes podem dar ∞ − ∞ na soma: nunca devolve NaN para a tela.
      out.push({ hours, months, p: Number.isFinite(p) ? p : 0.5 });
    }
  }
  return out;
}
