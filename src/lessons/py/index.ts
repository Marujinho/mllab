import type { Challenge } from '../types';
import { challenge1, python1 } from './l1';
import { challenge2, python2 } from './l2';
import { challenge3, python3 } from './l3';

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
];
