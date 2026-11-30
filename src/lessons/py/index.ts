import type { Challenge } from '../types';
import { challenge1, python1 } from './l1';
import { challenge2, python2 } from './l2';
import { challenge3, python3 } from './l3';
import { challenge4, python4 } from './l4';
import { challenge5, python5 } from './l5';
import { challenge6, python6 } from './l6';
import { challenge7, python7 } from './l7';
import { challenge8, python8 } from './l8';
import { challenge9, python9 } from './l9';
import { challenge10, python10 } from './l10';
import { challenge11, python11 } from './l11';
import { challenge12, python12 } from './l12';

/** O Python de cada aula, sem React: o pnpm check:python roda tudo num Python local. */
export interface PyLesson {
  id: string;
  python: string[];
  challenge: Challenge;
}

export const PY_LESSONS: PyLesson[] = [
  { id: 'o-que-e-ml', python: python1, challenge: challenge1 },
  { id: 'regressao-linear', python: python2, challenge: challenge2 },
  { id: 'gradiente-descendente', python: python3, challenge: challenge3 },
  { id: 'base-de-dados', python: python4, challenge: challenge4 },
  { id: 'preparando-dados', python: python5, challenge: challenge5 },
  { id: 'regressao-logistica', python: python6, challenge: challenge6 },
  { id: 'arvores-de-decisao', python: python7, challenge: challenge7 },
  { id: 'metricas', python: python8, challenge: challenge8 },
  { id: 'prevendo-mercado', python: python9, challenge: challenge9 },
  { id: 'neuronio', python: python10, challenge: challenge10 },
  { id: 'backpropagation', python: python11, challenge: challenge11 },
  { id: 'treinando-rede', python: python12, challenge: challenge12 },
];
