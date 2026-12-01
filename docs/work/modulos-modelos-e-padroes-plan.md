# Plan: Módulos 06 e 07 — Modelos que mais se usam e Encontrando padrões

**PRD**: `docs/work/modulos-modelos-e-padroes-prd.md` · **Approval**: skipped (--auto) · **Date**: 2026-11-30

## Approach
Sete `LessonDef` no padrão de `src/lessons/l7-arvores-de-decisao.tsx`, cada uma com a matemática num módulo puro novo em `src/data/` testado ao lado e o Python em `src/lessons/py/lN.ts`. Cinco subagentes em paralelo, cada um escrevendo **só arquivos novos** (nenhuma edição em arquivo existente), para não colidir: (A) Random Forest + Gradient Boosting, que dividem a árvore de regressão/classificação genérica; (B) KNN, reusando `src/data/dating.ts`; (C) SVM; (D) Naive Bayes; (E) K-means + PCA. Eu registro (`course.ts`, `py/index.ts`, `Concepts.tsx` com os termos que cada agente propõe, `README.md`), rodo tudo e commito uma aula por commit.

**Alternativas**: um agente por aula (7) — perde porque RF e boosting repetiriam a mesma árvore; um agente só — perde em tempo e em contexto (≈ 5 mil linhas).

## Decisions
| Decision | Chosen | Alternatives | Why | Asked / assumed |
|---|---|---|---|---|
| Boosting no Python | `HistGradientBoostingRegressor` | xgboost | Não existe no Pyodide | assumed |
| Nome do módulo 07 | "Encontrando padrões" | "Sem rótulo" | Pessoa pediu nome de verdade | asked |
| Execução | 5 subagentes, só arquivos novos | 1 ou 7 | Paralelo sem conflito | assumed |
| Arquivos | `l13-random-forest`, `l14-gradient-boosting`, `l15-knn`, `l16-svm`, `l17-naive-bayes`, `l18-k-means`, `l19-pca` | — | Continua a numeração | assumed |

## Critical files
| File | Role in this change |
|---|---|
| `src/lessons/l7-arvores-de-decisao.tsx` | Padrão de aula (lab, treino × teste) |
| `src/data/credit.ts` | Árvore testada em TS |
| `src/data/dating.ts` | Base do app de namoro (KNN) |
| `src/lessons/py/l8.ts` | Python + desafio com `solution` |
| `src/lessons/course.ts`, `src/lessons/py/index.ts`, `src/Concepts.tsx` | Registro |

## Tasks
### T18 — Random Forest (academia: cancelamento do plano)
- **Covers**: FR-1, FR-8, FR-9 · **Files**: `src/data/forest.ts`(+test), `src/lessons/l13-random-forest.tsx`, `src/lessons/py/l13.ts` · **Mirror**: `l7-arvores-de-decisao.tsx`, `credit.ts`
- **Tests**: bootstrap determinístico; floresta ≥ árvore no teste; importância soma 1; paridade com o Python · **Check**: `pnpm typecheck && pnpm test` + Python local · **Depends on**: —

### T19 — Gradient Boosting (preço de aluguel)
- **Covers**: FR-2, FR-8, FR-9 · **Files**: `src/data/boosting.ts`(+test), `src/lessons/l14-gradient-boosting.tsx`, `src/lessons/py/l14.ts` · **Mirror**: idem, `l3-gradient-descent.tsx`
- **Tests**: erro de treino cai a cada rodada; η = 0 não muda nada; paridade · **Depends on**: T18 (mesmo agente)

### T20 — KNN (app de namoro)
- **Covers**: FR-3, FR-8, FR-9 · **Files**: `src/data/knn.ts`(+test), `src/lessons/l15-knn.tsx`, `src/lessons/py/l15.ts` · **Mirror**: `l4-base-de-dados.tsx`, `l5-preparando-dados.tsx`, `dating.ts`
- **Tests**: k = 1 acerta 100% no treino; empate resolvido de forma determinística; sem escala a maior coluna domina · **Depends on**: —

### T21 — SVM (avaliações no app de entrega)
- **Covers**: FR-4, FR-8, FR-9 · **Files**: `src/data/svm.ts`(+test), `src/lessons/l16-svm.tsx`, `src/lessons/py/l16.ts` · **Mirror**: `l6-regressao-logistica.tsx`
- **Tests**: treino linear separa dados separáveis; vetores de suporte ficam na margem; C maior → margem menor · **Depends on**: —

### T22 — Naive Bayes (golpe no WhatsApp)
- **Covers**: FR-5, FR-8, FR-9, A10 · **Files**: `src/data/bayes.ts`(+test), `src/lessons/l17-naive-bayes.tsx`, `src/lessons/py/l17.ts` · **Mirror**: `l10-neuronio.tsx`
- **Tests**: Laplace com palavra nova finito; probabilidades somam 1; tokenização · **Depends on**: —

### T23 — K-means (clientes de e-commerce)
- **Covers**: FR-6, FR-8, FR-9, A10 · **Files**: `src/data/clusters.ts`(+test), `src/lessons/l18-k-means.tsx`, `src/lessons/py/l18.ts` · **Mirror**: `l3-gradient-descent.tsx` (passo a passo)
- **Tests**: inércia não sobe; grupo vazio não gera NaN; cotovelo · **Depends on**: —

### T24 — PCA (músicas de streaming)
- **Covers**: FR-7, FR-8, FR-9, A10 · **Files**: `src/data/pca.ts`(+test), `src/lessons/l19-pca.tsx`, `src/lessons/py/l19.ts` · **Mirror**: idem
- **Tests**: componentes ortogonais e unitários; variância explicada decrescente e soma 1; coluna constante sem NaN; confere com o Python · **Depends on**: T23 (mesmo agente)

### T25 — Registro, glossário e README
- **Covers**: FR-10, FR-11, G1 · **Files**: `src/lessons/course.ts`, `src/lessons/py/index.ts`, `src/Concepts.tsx`, `README.md`
- **Tests**: `src/course.test.ts` · **Check**: tudo + navegador · **Depends on**: T18–T24

## Coverage
| PRD item | Task |
|---|---|
| FR-1..7 | T18–T24 |
| FR-8, FR-9 | T18–T24 |
| FR-10, FR-11 | T25 |
| NFR-1..3 | T18–T24 (revisão) |
| A10 | T22, T23, T24 |

## Risks
| Risk | Where it bites | What to do if it does |
|---|---|---|
| Agentes divergem do padrão | Todas | Revisão minha + `/review-work` |
| Lab de floresta pesado | T18 | Menos árvores, `useMemo` |

## Verification
PRD §18.

## Review (2026-12-01)
Revisão independente sobre `79b8d54..HEAD`: 0 Critical, 0 High, 3 Medium, 7 Low. Corrigidos: contas na carga do app (curva do KNN 13× mais barata e em cache; K-means do cotovelo só quando o passo abre), afirmação de que XGBoost/LightGBM não rodam no navegador, teste do desafio 18 que aceitava centros incompletos, escolha de hiperparâmetro "olhando o teste" (texto agora pede validação), eixo cortado no passo 2 da aula 13, `early_stopping` descrito errado, exagero de velocidade no Naive Bayes, README. Abertos (Low): SVM ainda treina ~15 ms na carga; bundle 699 kB (era 523 kB); `eslint-disable` em l18 segue o padrão de l3/l11 (sem ESLint instalado); `rootFeatures` da aula 13 depende da ordem de sorteio de `fitForest`.
