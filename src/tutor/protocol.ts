/**
 * O contrato entre a página e o servidor local do tutor (PRD §11 Data & contracts).
 * Só tipos e limites: o servidor e o navegador importam daqui.
 */

export type ProviderId = 'subscription' | 'api';

export type TutorErrorCode =
  | 'auth'
  | 'rate_limit'
  | 'overloaded'
  | 'timeout'
  | 'network'
  | 'refusal'
  | 'unknown';

export const LIMITS = {
  /**
   * Corpo do POST inteiro. Cabe tudo abaixo no pior caso (acentos e escapes do JSON quase dobram
   * o tamanho em bytes): ~50 mil caracteres.
   */
  body: 256 * 1024,
  message: 4000,
  /** Mensagens anteriores enviadas (as mais recentes). */
  history: 12,
  historyText: 4000,
  /** Soma dos textos do histórico; o cliente corta as mais antigas para caber (FR-19). */
  historyTotal: 24_000,
  stepText: 6000,
  code: 12_000,
  output: 4000,
  title: 200,
  /** A resposta é cortada aqui (NFR-6). */
  reply: 12_000,
} as const;

export interface TutorStatus {
  subscription: boolean;
  api: boolean;
  model: string;
}

export interface TutorTurn {
  role: 'user' | 'tutor';
  text: string;
}

/** O que a pessoa está vendo agora: aula, passo e o código do passo (FR-11). */
export interface TutorContext {
  module: string;
  lesson: string;
  /** Índice do passo, a partir de 0. */
  step: number;
  stepTitle: string;
  stepText: string;
  code: string;
  output: string;
}

export interface ChatRequest {
  provider: ProviderId;
  message: string;
  context: TutorContext;
  history: TutorTurn[];
}

/** Eventos do stream (SSE): `event: <type>` e `data: <json>`. */
export type TutorEvent =
  | { type: 'start' }
  | { type: 'delta'; text: string }
  | { type: 'error'; code: TutorErrorCode }
  | { type: 'done'; interrupted: boolean };
