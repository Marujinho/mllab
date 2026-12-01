# PRD: Módulo 05 — Redes neurais

**Source**: `conversation` ("faz o módulo de redes neurais também", 2026-11-30) · **Type**: feature · **Status**: READY · **Approval**: skipped (--auto) · **Standards**: owasp-top10-2025 · **Date**: 2026-11-30

## 1. Overview
O módulo 05 aparece na trilha como "em breve" com três itens: O neurônio, Backpropagation, Treinando uma rede. Esta entrega escreve as três aulas no mesmo formato e tom das outras nove (4 passos + checagem, ~10–12 min, laboratório + Python, exemplos concretos da vida real), fechando o curso. Continua o pedido original: "nada abstrato", sempre exemplo real.

## 2. Problem
O curso para em modelos clássicos. Quem termina não sabe o que é um neurônio artificial, por que uma rede precisa de camadas e não-linearidade, como o erro volta pela rede (backprop) nem como treinar uma rede de verdade sem overfitting — a base de tudo o que se chama "IA" hoje.

## 3. Goals & Success Metrics
| Goal | Metric | Target | How it's measured |
|---|---|---|---|
| G1 Fechar a trilha | Aulas no módulo 05 | 3 aulas, `soon` vazio | `course.ts`; `LESSONS.length` = 12 |
| G2 Exemplos concretos | Cada aula com cenário real nomeado nos dados | 3/3 | Revisão |
| G3 Mesmo tamanho | 4 passos, ≤ 12 min | 3/3 | `src/course.test.ts` |
| G4 Python executável | Passos e desafios rodam | 100% | `pnpm check:python` |

**Non-goals**: frameworks de deep learning (PyTorch/TensorFlow não existem no Pyodide); CNN/transformers além de uma menção; GPU.

## 4. Users & Personas
A mesma pessoa das aulas anteriores, que já viu regressão logística (aula 06) e gradiente descendente (aula 03). Depois desta entrega ela entende um neurônio como "regressão logística com outro nome", sabe por que camadas escondidas resolvem fronteiras curvas, consegue seguir uma passada de backprop com números e treina uma rede no scikit-learn reconhecendo dígitos escritos à mão.

## 5. User Stories
- **US-1**: Como estudante, quero ver um neurônio decidir algo real (spam ou não num e-mail) com pesos que eu mexo, para entender soma ponderada + ativação e o limite de um neurônio só.
- **US-2**: Como estudante, quero acompanhar com números como o erro de uma rede pequena volta camada por camada (preço de corrida por app com tarifa dinâmica), para entender backpropagation sem mistério.
- **US-3**: Como estudante, quero treinar uma rede de verdade (dígitos escritos à mão, cancelamento de assinatura) ajustando épocas, neurônios e taxa de aprendizado, para saber treinar e reconhecer overfitting.

## 6. User Flows
Iguais às aulas existentes: trilha → aula → 4 passos (texto + figura | Laboratório / Python) → Checagem (3 perguntas + desafio). O tutor ("Tirar dúvida") funciona nas aulas novas sem mudança.

## 7. Functional Requirements
| ID | Requirement | Priority | Story | Acceptance criteria |
|---|---|---|---|---|
| FR-1 | Aula "O neurônio" (id `neuronio`): filtro de spam de e-mail com features concretas (links, palavras como "grátis"/"pix", remetente conhecido); soma ponderada, viés, ativação (degrau, sigmoide, ReLU); o neurônio é uma regressão logística; o limite: um caso que uma reta não separa (XOR-like do mundo real) | Must | US-1 | 4 passos + checagem; lab com sliders de pesos que muda a decisão de e-mails reais listados; um passo mostra que nenhum ajuste de um neurônio acerta tudo no caso não linear |
| FR-2 | Aula "Backpropagation" (id `backpropagation`): rede 2→2→1 que prevê preço de corrida por app (distância, horário de pico); passada para frente com números, erro, regra da cadeia, gradiente de cada peso, um passo de atualização reduzindo o erro | Must | US-2 | Lab mostra os números de cada neurônio e o gradiente de cada peso; botão "um passo" reduz o erro; gradientes conferem com diferença finita (teste) |
| FR-3 | Aula "Treinando uma rede" (id `treinando-rede`): treino em mini-lotes por épocas, taxa de aprendizado, número de neurônios, curvas de treino vs validação, overfitting e parada antecipada; Python com `MLPClassifier` em dígitos escritos à mão (`load_digits`) | Must | US-3 | Lab treina uma rede pequena no navegador num dataset 2D real-ish (cancelamento de assinatura de streaming) com curvas de erro; Python acerta > 90% nos dígitos de teste |
| FR-4 | Cada aula: 4 passos, 4 Pythons, 3 perguntas, desafio com teste e `solution` | Must | US-1..3 | `src/course.test.ts` e `pnpm check:python` |
| FR-5 | Dados determinísticos, iguais no lab e no Python | Must | US-1..3 | Testes de paridade (literais gerados do TS ou `Sorteio`) |
| FR-6 | Módulo 05 registrado sem "em breve"; glossário com os termos novos | Must | US-1..3 | `course.ts`; teste do glossário |
| FR-7 | README lista o módulo 05 | Should | — | Leitura |

## 8. Non-Functional Requirements
| ID | Category | Requirement | Acceptance criteria |
|---|---|---|---|
| NFR-1 | Performance | Treino no lab não trava a página: ≤ ~50 ms por quadro, animado em passos | Revisão + uso no navegador |
| NFR-2 | Consistência | Mesmos componentes e classes CSS; sem CSS novo salvo necessidade justificada | Revisão |
| NFR-3 | i18n | pt-BR | Revisão |

## 9. Out of Scope
- PyTorch/TensorFlow — não rodam no Pyodide.
- Redes convolucionais e transformers — só uma menção de "o que vem depois" no fim da aula 12.

## 10. Definition of Done
- [ ] Todo Must atende o critério de aceite
- [ ] `pnpm typecheck`, `pnpm test`, `pnpm check:python`, `pnpm build` verdes
- [ ] As três aulas abertas no navegador sem erro no console

## 11. Technical Context
**Stack & areas affected**: as mesmas do PRD `aulas-praticas-e-tutor-prd.md` §11. Arquivos novos em `src/data/`, `src/lessons/`, `src/lessons/py/`; edições em `course.ts`, `py/index.ts`, `Concepts.tsx`, `README.md`.

**Conventions**: aula = `src/lessons/l6-regressao-logistica.tsx` (a mais próxima: sigmoide, log-loss, limiar) e `l3-gradient-descent.tsx` (passos de treino animados); matemática pura em `src/data/*.ts` com teste ao lado (`src/data/dating.ts`, `src/data/market.ts` — newton/logística); Python em `src/lessons/py/lN.ts` com `solution` (`src/lessons/py/l8.ts`); dados gerados com `parkMiller`/`PY_RNG` (`src/data/rng.ts`, `src/lessons/py/rng.ts`).

**Architecture rules**: reusar `StepLayout`, `Bars`, `Plot`, `Slider`, `Readout`, `Callout`, `Formula`; sem dependências novas.

**Blast radius**: `course.ts` (trilha), `Concepts.tsx` (glossário), `py/index.ts`. Nada no tutor nem no servidor.

**Data & contracts**: None.

**Constraints**: `load_digits` precisa funcionar offline no Pyodide (o dataset vem dentro do scikit-learn).

**Dependencies**: None.

## 12. Security & Compliance

### OWASP Top 10:2025
| # | Category | Applies? | Requirement | How it's tested |
|---|---|---|---|---|
| A01 | Broken Access Control | Não — conteúdo estático, sem rotas novas | — | — |
| A02 | Security Misconfiguration | Não — sem configuração nova | — | — |
| A03 | Software Supply Chain Failures | Não — nenhuma dependência nova | — | Revisão do `package.json` (inalterado) |
| A04 | Cryptographic Failures | Não — sem segredos | — | — |
| A05 | Injection | Não — texto estático renderizado pelo React; Python roda no worker do aluno como hoje | — | — |
| A06 | Insecure Design | Não — sem fluxo novo de dados | — | — |
| A07 | Authentication Failures | Não | — | — |
| A08 | Software or Data Integrity Failures | Não | — | — |
| A09 | Security Logging and Alerting Failures | Não — sem servidor novo | — | — |
| A10 | Mishandling of Exceptional Conditions | Sim | Treino do lab com taxa alta não pode gerar NaN visível/travamento: valores não finitos viram estado "divergiu" | Teste da função de treino com η alto |

### Authorization matrix
Nenhuma rota, job ou handler novo.

**Existing controls at risk**: None identified.
**Secrets / PII touched**: None.

## 13. Do / Don't
- Do: ligar cada aula às anteriores (o neurônio é a regressão logística da aula 06; backprop é o gradiente descendente da aula 03 aplicado em cadeia).
- Do: números de verdade na tela (pesos, saídas, gradientes) — nada de "caixa preta".
- Don't: prometer que redes "pensam" — consequência: ensinar errado.

## 14. Risks & Caveats
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| `MLPClassifier` lento no Pyodide | Média | Passo demora | Rede pequena, `max_iter` baixo, `early_stopping` |
| Treino no lab pesado | Baixa | Página engasga | Rede minúscula, poucos pontos, passos por quadro |

## 15. Assumptions
| Assumption | Basis | If wrong |
|---|---|---|
| Os três títulos "em breve" são as três aulas | `src/lessons/course.ts` | Renomear |
| Spam, preço de corrida, churn e dígitos são exemplos "da vida real" suficientes | Pedido original | Trocar cenário |

## 16. Open Questions
None.

## 17. Tests
Funções de `src/data/neural.ts` (ativações, passada para frente, gradientes vs diferença finita, passo de treino reduz o erro, η alto → divergiu sem NaN, determinismo, paridade de dados com o Python); estrutura das aulas e glossário (`src/course.test.ts`); Python (`pnpm check:python`).

## 18. Verification
`pnpm typecheck && pnpm test && pnpm check:python && pnpm build`; abrir `#aula-neuronio`, `#aula-backpropagation`, `#aula-treinando-rede` no `pnpm dev` e checar o console.

## 19. Release Plan
- **Branch**: `feature/aulas-praticas-e-tutor` (continua a mesma branch, ainda sem PR)
- **Milestones**: single release
- **Migrations / ordering**: nenhuma
- **Config / secrets**: nenhum
- **Feature flag**: none
- **Rollout**: tudo de uma vez
- **Rollback**: `git revert` dos commits
- **Post-launch**: G1–G4 na revisão
