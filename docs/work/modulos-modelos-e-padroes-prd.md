# PRD: Módulos 06 e 07 — Modelos que mais se usam e Encontrando padrões

**Source**: `conversation` (lista de algoritmos mais usados colada pela pessoa; "pode seguir com os módulos 06 e 07", 2026-11-30; módulo 07 com nome de verdade, escolhido na pergunta "Rótulo") · **Type**: feature · **Status**: READY · **Approval**: skipped (--auto) · **Standards**: owasp-top10-2025 · **Date**: 2026-11-30

## 1. Overview
A pessoa comparou o curso com a lista dos algoritmos de ML mais usados: Random Forest, Gradient Boosting, SVM, KNN, Naive Bayes, K-means e PCA não têm aula. Esta entrega escreve sete aulas em dois módulos novos, no mesmo formato e tamanho das doze atuais (4 passos + checagem, ≤ 12 min, laboratório + Python, um caso real nomeado em cada aula):

- **06 · Modelos que mais se usam** (supervisionado): Random Forest, Gradient Boosting, KNN, SVM, Naive Bayes.
- **07 · Encontrando padrões** (não supervisionado): K-means, PCA. O nome evita "sem rótulo" no título; a primeira aula explica a diferença entre dado com e sem rótulo.

## 2. Problem
Quem termina o curso conhece regressão, árvore e redes, mas não os modelos que mais aparecem em trabalho com dados em tabela (florestas e boosting), nem os clássicos de vizinhança, margem e probabilidade, nem como achar grupos e resumir colunas quando não há resposta certa.

## 3. Goals & Success Metrics
| Goal | Metric | Target | How it's measured |
|---|---|---|---|
| G1 Cobrir a lista | Algoritmos da lista com aula própria | 11/11 (exceto CNN/RNN/transformers) | `course.ts`; `LESSONS.length` = 19 |
| G2 Exemplos concretos | Cada aula com cenário real nos dados | 7/7 | Revisão |
| G3 Mesmo tamanho | 4 passos, ≤ 12 min, 3 perguntas | 7/7 | `src/course.test.ts` |
| G4 Python executável | Passos e desafios rodam | 100% | `pnpm check:python` |

**Non-goals**: XGBoost/LightGBM/CatBoost como pacotes (são dependências à parte; a revisão viu xgboost e lightgbm no lock do Pyodide, mas ficamos no `HistGradientBoosting*` do scikit-learn e dizemos que é a mesma ideia); deep learning (CNN, RNN, transformers).

## 4. Users & Personas
A mesma pessoa das aulas anteriores. Já viu árvore de decisão (aula 07), métricas (08), regressão logística (06), escala de features (05) e a base do app de namoro (04).

## 5. User Stories
- **US-1**: Quero ver por que muitas árvores votando erram menos que uma (academia: quem vai cancelar o plano).
- **US-2**: Quero ver árvores pequenas corrigindo o erro das anteriores, uma por vez (preço de aluguel).
- **US-3**: Quero achar os perfis mais parecidos com o meu e entender o papel de k e da escala (app de namoro).
- **US-4**: Quero ver a fronteira de maior margem e os vetores de suporte (avaliações de restaurante no app de entrega: positiva ou negativa).
- **US-5**: Quero calcular, com contagem de palavras, a chance de uma mensagem ser golpe (golpe no WhatsApp).
- **US-6**: Quero agrupar clientes sem rótulo e escolher quantos grupos (e-commerce).
- **US-7**: Quero resumir muitas colunas em duas e enxergar os grupos (músicas de um app de streaming).

## 6. User Flows
Iguais às aulas existentes: trilha → aula → 4 passos (texto + figura | Laboratório / Python) → Checagem (3 perguntas + desafio). O tutor funciona sem mudança.

## 7. Functional Requirements
| ID | Requirement | Priority | Story | Acceptance criteria |
|---|---|---|---|---|
| FR-1 | Aula "Random Forest" (id `random-forest`): bootstrap, sorteio de features, votação, comparação 1 árvore × floresta no teste, importância das features | Must | US-1 | Lab: número de árvores muda a acurácia de teste e mostra os votos de um cliente; floresta ≥ árvore única no teste (teste) |
| FR-2 | Aula "Gradient Boosting" (id `gradient-boosting`): resíduos, árvores rasas em sequência, taxa de aprendizado, número de rodadas e overfitting; Python com `HistGradientBoostingRegressor` | Must | US-2 | Lab: cada rodada reduz o erro de treino (teste); curva treino × teste por rodada |
| FR-3 | Aula "KNN" (id `knn`): distância, k vizinhos, voto, efeito de k (1 decora, grande demais borra), escala | Must | US-3 | Lab: escolher k mostra os vizinhos e a decisão; sem escala a coluna maior domina (teste) |
| FR-4 | Aula "SVM" (id `svm`): margem, vetores de suporte, C (margem dura × flexível), kernel para fronteira curva | Must | US-4 | Lab: reta com margem e vetores de suporte destacados; treino linear converge (teste) |
| FR-5 | Aula "Naive Bayes" (id `naive-bayes`): contagem de palavras, probabilidades por classe, suposição "ingênua", suavização de Laplace, log | Must | US-5 | Lab: digitar/escolher mensagem e ver a conta palavra a palavra; palavra nunca vista não zera (teste) |
| FR-6 | Aula "K-means" (id `k-means`): dado sem rótulo, centros, atribuir/mover, inércia, método do cotovelo, nomear os grupos | Must | US-6 | Lab: um passo por clique; inércia nunca sobe entre passos (teste) |
| FR-7 | Aula "PCA" (id `pca`): variância, componentes, variância explicada, projeção em 2D, escala antes | Must | US-7 | Lab: projeção 2D com grupos visíveis; componentes ortogonais e variância decrescente (teste) |
| FR-8 | Cada aula: 4 passos, 4 Pythons, 3 perguntas, desafio com teste e `solution` | Must | US-1..7 | `src/course.test.ts`, `pnpm check:python` |
| FR-9 | Dados determinísticos, iguais no lab e no Python | Must | US-1..7 | Testes de paridade (`parkMiller`/`Sorteio` ou literais) |
| FR-10 | Módulos 06 e 07 registrados; glossário com os termos novos | Must | — | `course.ts`; teste do glossário |
| FR-11 | README lista os módulos | Should | — | Leitura |

## 8. Non-Functional Requirements
| ID | Category | Requirement | Acceptance criteria |
|---|---|---|---|
| NFR-1 | Performance | Treino no lab (floresta, boosting) não trava a página: dados pequenos, cálculo memorizado | Uso no navegador |
| NFR-2 | Consistência | Mesmos componentes (`StepLayout`, `Plot`, `Slider`, `Readout`, `Callout`, `Formula`, `Bars`); sem CSS novo salvo justificado | Revisão |
| NFR-3 | i18n | pt-BR | Revisão |

## 9. Out of Scope
XGBoost/LightGBM/CatBoost como pacotes; CNN, RNN, transformers; DBSCAN e clustering hierárquico.

## 10. Definition of Done
- [ ] Todo Must atende o critério de aceite
- [ ] `pnpm typecheck`, `pnpm test`, `pnpm check:python`, `pnpm build` verdes
- [ ] As sete aulas abertas no navegador sem erro no console

## 11. Technical Context
**Stack & areas affected**: as mesmas de `aulas-praticas-e-tutor-prd.md` §11. Arquivos novos em `src/data/`, `src/lessons/`, `src/lessons/py/`; edições em `course.ts`, `py/index.ts`, `Concepts.tsx`, `README.md`.

**Conventions**: aula = `src/lessons/l7-arvores-de-decisao.tsx` (árvore, treino × teste) e `l6-regressao-logistica.tsx`; matemática pura em `src/data/*.ts` com teste ao lado (`src/data/credit.ts`, `src/data/dating.ts`); Python em `src/lessons/py/lN.ts` com `solution` (`src/lessons/py/l8.ts`); dados com `parkMiller`/`PY_RNG`.

**Architecture rules**: sem dependências novas; reusar `src/data/dating.ts` no KNN.

**Blast radius**: `course.ts`, `Concepts.tsx`, `py/index.ts`, `README.md`. Nada no tutor nem no servidor.

**Data & contracts**: None. **Dependencies**: None.

**Constraints**: `HistGradientBoosting*`, `RandomForestClassifier`, `KNeighborsClassifier`, `SVC`, `MultinomialNB`, `KMeans`, `PCA` existem no scikit-learn do Pyodide.

## 12. Security & Compliance

### OWASP Top 10:2025
| # | Category | Applies? | Requirement | How it's tested |
|---|---|---|---|---|
| A01 | Broken Access Control | Não — conteúdo estático, sem rotas | — | — |
| A02 | Security Misconfiguration | Não — sem configuração nova | — | — |
| A03 | Software Supply Chain Failures | Não — nenhuma dependência nova | — | `package.json` inalterado |
| A04 | Cryptographic Failures | Não — sem segredos | — | — |
| A05 | Injection | Não — texto estático pelo React; texto digitado no lab do Naive Bayes só é tokenizado e mostrado como texto | — | Revisão |
| A06 | Insecure Design | Não — sem fluxo novo de dados | — | — |
| A07 | Authentication Failures | Não | — | — |
| A08 | Software or Data Integrity Failures | Não | — | — |
| A09 | Security Logging and Alerting Failures | Não — sem servidor novo | — | — |
| A10 | Mishandling of Exceptional Conditions | Sim | Contas não podem gerar NaN/Infinity na tela: Naive Bayes com palavra nova (Laplace + log), K-means com grupo vazio, PCA com coluna constante | Testes das funções nesses casos |

### Authorization matrix
Nenhuma rota, job ou handler novo.

**Existing controls at risk**: None. **Secrets / PII touched**: None (dados sintéticos).

## 13. Do / Don't
- Do: ligar cada aula às anteriores (floresta e boosting são árvores da aula 07; KNN depende da escala da aula 05; SVM e logística traçam fronteiras como na aula 06).
- Do: dizer quando usar cada modelo na prática.
- Don't: chamar `HistGradientBoosting` de XGBoost — consequência: ensinar errado.

## 14. Risks & Caveats
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Floresta/boosting pesados no lab | Média | Página engasga | Poucos dados, árvores rasas, `useMemo` por parâmetro |
| Python lento no Pyodide | Baixa | Passo demora | Poucos estimadores |

## 15. Assumptions
| Assumption | Basis | If wrong |
|---|---|---|
| Nome do módulo 07: "Encontrando padrões" | Resposta da pessoa ("Nome de verdade p/ módulo 07") | Renomear em `course.ts` |
| Cenários listados são "vida real" suficientes | Pedido original | Trocar cenário |

## 16. Open Questions
None.

## 17. Tests
Funções puras de cada `src/data/*.ts` novo (casos listados em FR-1..7 e A10, determinismo, paridade com o Python); estrutura e glossário (`src/course.test.ts`); Python (`pnpm check:python`).

## 18. Verification
`pnpm typecheck && pnpm test && pnpm check:python && pnpm build`; abrir as sete aulas no `pnpm dev` e checar o console.

## 19. Release Plan
- **Branch**: `feature/aulas-praticas-e-tutor` (entra no PR #1 aberto)
- **Milestones**: single release
- **Migrations / ordering**: nenhuma · **Config / secrets**: nenhum · **Feature flag**: none
- **Rollout**: tudo de uma vez · **Rollback**: `git revert` dos commits
- **Post-launch**: G1–G4 na revisão
