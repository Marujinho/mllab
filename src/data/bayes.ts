/**
 * Aula 17: mensagens de WhatsApp inventadas (golpe × normal) e um Naive Bayes multinomial
 * mínimo, igual ao CountVectorizer(strip_accents="unicode") + MultinomialNB(alpha=1) do
 * scikit-learn: conta palavras por classe, suaviza com Laplace e soma logs.
 */
export interface Message {
  text: string;
  /** O rótulo: é golpe? */
  scam: boolean;
}

export type Cls = 'scam' | 'normal';

/** O laboratório não tokeniza mais que isto do texto digitado. */
export const MAX_CHARS = 200;

/**
 * Como o CountVectorizer: minúsculas, sem acento, palavras de 2 letras ou mais. Pontuação e
 * espaço separam palavras; "guarda-chuva" vira "guarda" e "chuva".
 */
export function tokenize(text: string): string[] {
  const clean = text
    .slice(0, MAX_CHARS)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '');
  return clean.match(/[\p{L}\p{N}_]{2,}/gu) ?? [];
}

const g = (text: string): Message => ({ text, scam: true });
const n = (text: string): Message => ({ text, scam: false });

/** 40 para treinar (golpe e normal alternados) e 8 para testar. Nada de nomes de bancos ou marcas. */
export const MESSAGES: Message[] = [
  g('seu pix foi bloqueado, clique no link para liberar'),
  n('oi mãe, chego em casa umas sete'),
  g('oi mãe, troquei de número, salva esse aqui'),
  n('pai, comprei o pão, quer mais alguma coisa?'),
  g('mãe, meu celular quebrou, me manda um pix urgente'),
  n('te mando o pix da pizza quando chegar'),
  g('parabéns, você ganhou um prêmio! clique no link'),
  n('a reunião mudou para amanhã às dez'),
  g('sua conta será bloqueada hoje, atualize seus dados no link'),
  n('bom dia, tudo bem com vocês?'),
  g('oi pai, esse é meu número novo, preciso de um pix'),
  n('mãe, posso dormir na casa da vizinha hoje?'),
  g('promoção relâmpago: celular grátis, clique agora'),
  n('o jogo de domingo vai ser no campo do bairro'),
  g('seu cartão foi clonado, confirme seus dados no link'),
  n('manda a foto do bolo que você fez'),
  g('URGENTE: pague a taxa para liberar sua entrega'),
  n('já paguei a conta de luz, te mando o comprovante'),
  g('oi, sou eu, troquei de número, me ajuda com um pix'),
  n('vou atrasar uns dez minutos, o ônibus demorou'),
  g('você foi sorteado! envie seus dados para receber o prêmio'),
  n('obrigado pelo presente, adorei'),
  g('sua encomenda está retida, pague a taxa no link'),
  n('alguém vai no churrasco no sábado?'),
  g('mãe, apaga o número antigo, esse é o novo'),
  n('pai, o carro fez um barulho estranho hoje'),
  g('ganhe dinheiro em casa, renda extra garantida, clique aqui'),
  n('fiz o pix do aluguel agora de manhã'),
  g('seu cpf tem pendência, regularize agora pelo link'),
  n('lembra de levar o guarda-chuva, vai chover'),
  g('confirme o código que chegou por sms para liberar sua conta'),
  n('a aula de hoje foi cancelada'),
  g('pix devolvido por engano, devolva urgente para este número'),
  n('mãe, onde fica o carregador do celular?'),
  g('oferta exclusiva só hoje: clique no link e ganhe desconto'),
  n('segue o link da reunião de amanhã'),
  g('pai, troquei de celular, faz um pix pra mim que depois te pago'),
  n('chegou a encomenda que você pediu'),
  g('atenção: seu acesso foi bloqueado, clique para desbloquear'),
  n('feliz aniversário, muita saúde e paz'),
  // teste
  g('vaga de emprego: ganhe por dia curtindo vídeos, chame no link'),
  n('vamos almoçar juntos na sexta?'),
  g('sua fatura venceu, pague hoje para não ser bloqueado'),
  n('o médico remarcou a consulta para quinta'),
  g('oi mãe, número novo, depois te explico, me manda um pix'),
  n('pode deixar que eu busco as crianças na escola'),
  g('você ganhou um cupom grátis, clique no link para resgatar'),
  n('mandei no grupo o número do encanador'),
];

export const TRAIN_SIZE = 40;
export const TRAIN = MESSAGES.slice(0, TRAIN_SIZE);
export const TEST = MESSAGES.slice(TRAIN_SIZE);

export interface Model {
  /** As palavras do treino, em ordem alfabética (como o vocabulary_ do scikit-learn). */
  vocab: string[];
  /** Quantas vezes cada palavra apareceu em cada classe. */
  counts: Record<Cls, Map<string, number>>;
  /** Total de palavras escritas em cada classe. */
  totals: Record<Cls, number>;
  /** Quantas mensagens de cada classe. */
  docs: Record<Cls, number>;
  /** Suavização de Laplace (1 = a do MultinomialNB). */
  alpha: number;
}

export const clsOf = (m: Message): Cls => (m.scam ? 'scam' : 'normal');

export function fit(messages: Message[], alpha = 1): Model {
  const counts: Record<Cls, Map<string, number>> = { scam: new Map(), normal: new Map() };
  const totals: Record<Cls, number> = { scam: 0, normal: 0 };
  const docs: Record<Cls, number> = { scam: 0, normal: 0 };
  const vocab = new Set<string>();
  for (const m of messages) {
    const c = clsOf(m);
    docs[c] += 1;
    for (const w of tokenize(m.text)) {
      counts[c].set(w, (counts[c].get(w) ?? 0) + 1);
      totals[c] += 1;
      vocab.add(w);
    }
  }
  return { vocab: [...vocab].sort(), counts, totals, docs, alpha };
}

export const countOf = (m: Model, w: string, c: Cls) => m.counts[c].get(w) ?? 0;

/** Chance a priori: a fração das mensagens de treino em cada classe. */
export function prior(m: Model, c: Cls): number {
  const all = m.docs.scam + m.docs.normal;
  return all === 0 ? 0.5 : m.docs[c] / all;
}

/**
 * P(palavra | classe) = (contagem + α) / (total da classe + α·V). Com α = 0 é a conta crua,
 * que pode dar 0 (e, sem nenhuma palavra na classe, 0/0: devolvemos 0).
 */
export function wordProb(m: Model, w: string, c: Cls, alpha = m.alpha): number {
  const den = m.totals[c] + alpha * m.vocab.length;
  return den === 0 ? 0 : (countOf(m, w, c) + alpha) / den;
}

/** P(golpe) a partir dos dois logs, sem estourar: 1 / (1 + e^(normal − golpe)). */
export function fromLogs(logScam: number, logNormal: number): number {
  return 1 / (1 + Math.exp(logNormal - logScam));
}

export interface WordRow {
  word: string;
  scamCount: number;
  normalCount: number;
  pScam: number;
  pNormal: number;
  /** log P(w|golpe) − log P(w|normal): positivo puxa para golpe. null se alguma chance é 0. */
  logRatio: number | null;
}

export interface Explanation {
  /** Palavras do vocabulário, na ordem da mensagem (repetidas contam de novo). */
  rows: WordRow[];
  /** Palavras que o treino nunca viu: o modelo as ignora, como o CountVectorizer. */
  unknown: string[];
  logPrior: Record<Cls, number>;
  /** log da chance a priori + soma dos logs das palavras; null se alguma palavra zerou a classe. */
  logScore: Record<Cls, number | null>;
  /** P(golpe | mensagem); null quando as duas classes zeraram (0/0, sem resposta). */
  pScam: number | null;
}

export function explain(m: Model, text: string, alpha = m.alpha): Explanation {
  const known = new Set(m.vocab);
  const rows: WordRow[] = [];
  const unknown: string[] = [];
  for (const w of tokenize(text)) {
    if (!known.has(w)) {
      unknown.push(w);
      continue;
    }
    const pScam = wordProb(m, w, 'scam', alpha);
    const pNormal = wordProb(m, w, 'normal', alpha);
    rows.push({
      word: w,
      scamCount: countOf(m, w, 'scam'),
      normalCount: countOf(m, w, 'normal'),
      pScam,
      pNormal,
      logRatio: pScam > 0 && pNormal > 0 ? Math.log(pScam) - Math.log(pNormal) : null,
    });
  }
  const logPrior: Record<Cls, number> = { scam: Math.log(prior(m, 'scam')), normal: Math.log(prior(m, 'normal')) };
  const score = (c: Cls): number | null => {
    if (!Number.isFinite(logPrior[c])) return null;
    let s = logPrior[c];
    for (const r of rows) {
      const p = c === 'scam' ? r.pScam : r.pNormal;
      if (p <= 0) return null;
      s += Math.log(p);
    }
    return s;
  };
  const logScore: Record<Cls, number | null> = { scam: score('scam'), normal: score('normal') };
  const { scam, normal } = logScore;
  const pScam = scam === null ? (normal === null ? null : 0) : normal === null ? 1 : fromLogs(scam, normal);
  return { rows, unknown, logPrior, logScore, pScam };
}

export interface OneWord {
  prior: number;
  pScam: number;
  pNormal: number;
  /** P(golpe | palavra) pela regra de Bayes, sem suavização; null se a palavra não existe em nenhuma classe. */
  posterior: number | null;
}

/** A regra de Bayes com uma palavra só e a conta crua (α = 0), como no passo 2. */
export function oneWord(m: Model, w: string): OneWord {
  const pr = prior(m, 'scam');
  const pScam = wordProb(m, w, 'scam', 0);
  const pNormal = wordProb(m, w, 'normal', 0);
  const top = pr * pScam;
  const den = top + (1 - pr) * pNormal;
  return { prior: pr, pScam, pNormal, posterior: den > 0 ? top / den : null };
}

/** As palavras mais escritas no treino (desempate alfabético). */
export function topWords(m: Model, k: number): string[] {
  const total = (w: string) => countOf(m, w, 'scam') + countOf(m, w, 'normal');
  return [...m.vocab].sort((a, b) => total(b) - total(a) || (a < b ? -1 : a > b ? 1 : 0)).slice(0, k);
}

/** Golpe se P(golpe) > 50% (no empate o scikit-learn fica com a primeira classe: normal). */
export function predict(m: Model, text: string): boolean {
  return (explain(m, text).pScam ?? 0) > 0.5;
}

export function accuracy(m: Model, messages: Message[]): number {
  if (messages.length === 0) return NaN;
  return messages.filter((x) => predict(m, x.text) === x.scam).length / messages.length;
}

export const MODEL = fit(TRAIN);
