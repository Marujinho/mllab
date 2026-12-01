/**
 * As aulas do curso só com id e número de passos, sem React: o servidor da conta valida o
 * progresso contra esta lista (PRD login FR-6). src/course.test.ts garante que ela bate com LESSONS.
 * O último passo válido é `steps` (a checagem), como em LessonView.
 */
export const CATALOG: ReadonlyArray<{ readonly id: string; readonly steps: number }> = [
  { id: 'o-que-e-ml', steps: 4 },
  { id: 'regressao-linear', steps: 4 },
  { id: 'gradiente-descendente', steps: 4 },
  { id: 'base-de-dados', steps: 4 },
  { id: 'preparando-dados', steps: 4 },
  { id: 'regressao-logistica', steps: 4 },
  { id: 'arvores-de-decisao', steps: 4 },
  { id: 'metricas', steps: 4 },
  { id: 'prevendo-mercado', steps: 4 },
  { id: 'neuronio', steps: 4 },
  { id: 'backpropagation', steps: 4 },
  { id: 'treinando-rede', steps: 4 },
  { id: 'random-forest', steps: 4 },
  { id: 'gradient-boosting', steps: 4 },
  { id: 'knn', steps: 4 },
  { id: 'svm', steps: 4 },
  { id: 'naive-bayes', steps: 4 },
  { id: 'k-means', steps: 4 },
  { id: 'pca', steps: 4 },
];

const byId = new Map(CATALOG.map((l) => [l.id, l.steps]));

/** Número de passos da aula, ou undefined se a aula não existe. */
export function stepCountOf(id: string): number | undefined {
  return byId.get(id);
}
