import { lesson1 } from './l1-what-is-ml';
import { lesson2 } from './l2-linear-regression';
import { lesson3 } from './l3-gradient-descent';
import type { LessonDef, ModuleDef } from './types';

export const COURSE: ModuleDef[] = [
  { id: 'fundamentos', title: 'Fundamentos', lessons: [lesson1, lesson2, lesson3] },
  { id: 'classificacao', title: 'Classificação', lessons: [], soon: ['Regressão logística', 'Árvores de decisão', 'Métricas'] },
  { id: 'redes-neurais', title: 'Redes neurais', lessons: [], soon: ['O neurônio', 'Backpropagation', 'Treinando uma rede'] },
];

export const LESSONS: LessonDef[] = COURSE.flatMap((m) => m.lessons);
export const lessonById = (id: string) => LESSONS.find((l) => l.id === id);
export const moduleOf = (id: string) => COURSE.find((m) => m.lessons.some((l) => l.id === id));
