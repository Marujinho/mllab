# Plan: Módulo 05 — Redes neurais

**PRD**: `docs/work/modulo-redes-neurais-prd.md` · **Approval**: skipped (--auto) · **Date**: 2026-11-30

## Approach
Três `LessonDef` no padrão de `src/lessons/l6-regressao-logistica.tsx`, com toda a matemática de rede num só módulo puro `src/data/neural.ts` (ativações, rede densa pequena com passada para frente, backprop explícito por peso, passo de SGD, treino por épocas com histórico de erro de treino/validação), testado ao lado, incluindo gradiente vs diferença finita. Datasets: e-mails (literal, ~16 linhas), corridas (literal, ~12), clientes de streaming (gerados com `parkMiller`, ~200, fronteira curva). Python: numpy à mão nas aulas 10–11; `MLPClassifier` em `load_digits` na aula 12. Escrito por um subagente só (as três aulas dividem `neural.ts`); eu reviso, registro e commito.

**Alternativas**: um agente por aula — perde por três implementações da mesma matemática; lab da aula 12 com dígitos 8×8 — perde por exigir embutir 1797 imagens no bundle (fica só no Python).

## Decisions
| Decision | Chosen | Alternatives | Why | Asked / assumed |
|---|---|---|---|---|
| Matemática da rede | Implementação própria em TS, explícita | Biblioteca | Sem dependência; números visíveis na aula | assumed |
| Dígitos | Só no Python (`load_digits`) | Embutir no lab | Bundle; o dataset já vem no scikit-learn | assumed |
| Execução | 1 subagente para as 3 aulas | 3 subagentes | Matemática compartilhada | assumed |

## Critical files
| File | Role in this change |
|---|---|
| `src/lessons/l6-regressao-logistica.tsx` | Padrão de aula mais próximo |
| `src/lessons/l3-gradient-descent.tsx` | Padrão de treino animado passo a passo |
| `src/data/market.ts` | Logística/treino em TS testado |
| `src/lessons/py/l8.ts` | Python + desafio com `solution` |
| `src/lessons/course.ts` | Registro |

## Tasks
### T14 — Matemática de redes + aula "O neurônio"
- **Covers**: FR-1, FR-4, FR-5, A10
- **Files**: `src/data/neural.ts` (new), `src/data/neural.test.ts` (new), `src/lessons/l10-neuronio.tsx` (new), `src/lessons/py/l10.ts` (new), `src/lessons/py/index.ts`
- **Mirror**: `src/lessons/l6-regressao-logistica.tsx`, `src/data/dating.ts`, `src/lessons/py/l6.ts`
- **Do**: ativações; neurônio; dataset de e-mails; caso não linear; aula de 4 passos.
- **Tests**: ativações nas bordas; decisão do neurônio; nenhum peso de um neurônio separa o caso não linear (busca em grade); paridade TS/Python dos e-mails.
- **Check**: `pnpm typecheck && pnpm test && pnpm check:python`
- **Depends on**: —

### T15 — Aula "Backpropagation"
- **Covers**: FR-2, FR-4, FR-5
- **Files**: `src/data/neural.ts`, `src/data/neural.test.ts`, `src/lessons/l11-backpropagation.tsx`, `src/lessons/py/l11.ts`, `src/lessons/py/index.ts`
- **Mirror**: `src/lessons/l3-gradient-descent.tsx` (passo a passo)
- **Do**: rede 2→2→1 de preço de corrida; forward/backward explícitos; um passo de SGD.
- **Tests**: gradientes == diferença finita (tolerância 1e-5); um passo com η pequeno reduz o erro; determinismo.
- **Check**: idem
- **Depends on**: T14

### T16 — Aula "Treinando uma rede"
- **Covers**: FR-3, FR-4, FR-5, NFR-1, A10
- **Files**: `src/data/neural.ts`, `src/data/neural.test.ts`, `src/lessons/l12-treinando-rede.tsx`, `src/lessons/py/l12.ts`, `src/lessons/py/index.ts`
- **Mirror**: `src/lessons/l3-gradient-descent.tsx`, `src/lessons/l7-arvores-de-decisao.tsx` (curvas treino/teste)
- **Do**: clientes de streaming gerados; treino por épocas com histórico; épocas/neurônios/η; overfitting e parada antecipada; Python com `MLPClassifier` em `load_digits`.
- **Tests**: treino reduz o erro; η alto → estado divergiu sem NaN; histórico tem uma entrada por época; dataset determinístico e igual ao Python.
- **Check**: idem
- **Depends on**: T15

### T17 — Registro, glossário e README
- **Covers**: FR-6, FR-7, G1
- **Files**: `src/lessons/course.ts`, `src/Concepts.tsx`, `README.md`
- **Mirror**: commit `150078d`
- **Do**: módulo 05 com as três aulas, sem `soon`; termos novos; README.
- **Tests**: `src/course.test.ts` (já cobre estrutura e glossário)
- **Check**: `pnpm test && pnpm build`; navegador nas três aulas
- **Depends on**: T14–T16

## Coverage
| PRD item | Task |
|---|---|
| FR-1 | T14 |
| FR-2 | T15 |
| FR-3, NFR-1 | T16 |
| FR-4, FR-5 | T14–T16 |
| FR-6, FR-7 | T17 |
| NFR-2, NFR-3 | T14–T16 (revisão) |
| A10 | T14, T16 |

## Risks
| Risk | Where it bites | What to do if it does |
|---|---|---|
| `MLPClassifier` lento | T16 Python | Reduzir `hidden_layer_sizes`/`max_iter` |
| Lab engasga | T16 | Menos pontos, menos épocas por quadro |

## Verification
PRD §18.
