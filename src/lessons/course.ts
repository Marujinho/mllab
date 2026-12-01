import { lesson1 } from './l1-what-is-ml';
import { lesson2 } from './l2-linear-regression';
import { lesson3 } from './l3-gradient-descent';
import { lesson4 } from './l4-base-de-dados';
import { lesson5 } from './l5-preparando-dados';
import { lesson6 } from './l6-regressao-logistica';
import { lesson7 } from './l7-arvores-de-decisao';
import { lesson8 } from './l8-metricas';
import { lesson9 } from './l9-prevendo-mercado';
import { lesson10 } from './l10-neuronio';
import { lesson11 } from './l11-backpropagation';
import { lesson12 } from './l12-treinando-rede';
import { lesson13 } from './l13-random-forest';
import { lesson14 } from './l14-gradient-boosting';
import { lesson15 } from './l15-knn';
import { lesson16 } from './l16-svm';
import { lesson17 } from './l17-naive-bayes';
import { lesson18 } from './l18-k-means';
import { lesson19 } from './l19-pca';
import type { LessonDef, ModuleDef } from './types';

export const COURSE: ModuleDef[] = [
  { id: 'fundamentos', title: 'Fundamentos', lessons: [lesson1, lesson2, lesson3] },
  { id: 'dados', title: 'Dados do mundo real', lessons: [lesson4, lesson5] },
  { id: 'classificacao', title: 'Classificação', lessons: [lesson6, lesson7, lesson8] },
  { id: 'mercado', title: 'Mercado financeiro', lessons: [lesson9] },
  { id: 'redes-neurais', title: 'Redes neurais', lessons: [lesson10, lesson11, lesson12] },
  { id: 'modelos-populares', title: 'Modelos que mais se usam', lessons: [lesson13, lesson14, lesson15, lesson16, lesson17] },
  { id: 'padroes', title: 'Encontrando padrões', lessons: [lesson18, lesson19] },
];

export const LESSONS: LessonDef[] = COURSE.flatMap((m) => m.lessons);
export const lessonById = (id: string) => LESSONS.find((l) => l.id === id);
export const moduleOf = (id: string) => COURSE.find((m) => m.lessons.some((l) => l.id === id));
