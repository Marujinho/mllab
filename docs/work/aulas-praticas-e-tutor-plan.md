# Plan: Aulas práticas com exemplos reais + tutor com Claude

**PRD**: `docs/work/aulas-praticas-e-tutor-prd.md` · **Approval**: skipped (--auto) · **Date**: 2026-11-30

## Approach
Duas frentes independentes sobre a mesma base.

**Aulas**: seis `LessonDef` novos, cada um no padrão de `src/lessons/l2-linear-regression.tsx` (estado do lab no `Body`, um `StepLayout` por passo, `Bars` como figura, `Plot`/`Slider`/`Readout` no lab) com Python em `src/lessons/py/lN.ts`. A matemática de cada lab fica em funções puras em `src/data/<tema>.ts`, com teste Vitest ao lado. Dataset pequeno (≤ 40 linhas) vai como literal no TS e no Python, como os apartamentos; dataset grande (fraude, bolsa) é gerado por um PRNG inteiro (Park–Miller, exato em double) com a mesma implementação em TS e em Python, para o lab e o código mostrarem os mesmos números. As aulas são escritas em paralelo por subagentes (uma frente por par de aulas), cada um só com os próprios arquivos; registro na trilha, glossário e textos compartilhados ficam comigo.

**Tutor**: espelha o mentor do system-design-practice, simplificado (só conversa, sem ferramenta de proposta, conversa na memória do navegador). Middleware Connect num plugin Vite (`configureServer` + `configurePreviewServer`) servindo `/__mllab/tutor/{status,chat}`, protegido por guard (loopback, Host, Origin, JSON, limites). Dois provedores: `subscription` (o `claude` instalado, modo print, sem ferramentas/MCP/settings, sem herdar credenciais de API) e `api` (`@anthropic-ai/sdk`, chave do ambiente). Resposta em SSE. No navegador, um painel lateral na aula monta o contexto (aula, passo, texto do passo, código e saída atuais) e lê o stream.

**Alternativas**: (a) API key colada no navegador com acesso direto — perde por expor a chave (A04) e contrariar a referência; (b) servidor Node separado — perde por exigir um segundo processo; o plugin Vite já roda em `dev` e `preview`; (c) copiar o código do system-design-practice inteiro (zod, store em disco, propostas) — perde por escopo: o MLLab não tem diagramas nem persistência.

## Decisions
| Decision | Chosen | Alternatives | Why | Asked / assumed |
|---|---|---|---|---|
| Test runner | Vitest 5.0.5, ambiente node | Node test runner | Mesmo da referência; TS sem build | assumed |
| Validação do corpo | Funções manuais tipadas | zod | Evita dependência nova; contrato pequeno | assumed |
| Modelo / esforço | `claude-opus-5-5`, `low`; env `MLLAB_TUTOR_MODEL` | `medium` | Chat de dúvidas curto; referência usa `medium` com tool | assumed |
| Dados grandes | PRNG Park–Miller espelhado TS/Python | CSV no repo | Determinístico, sem arquivo grande, mesmos números | assumed |
| Verificação Python | `pnpm check:python` (vitest, config própria) roda snippets e desafios com `MLLAB_PYTHON` ou `python3` | Pyodide em Node | Rápido; venv local com numpy/pandas/sklearn/matplotlib | assumed |
| Commits das aulas | Subagentes não commitam; eu commito uma aula por commit após checar | worktrees | Evita corrida no índice git | assumed |

## Critical files
| File | Role in this change |
|---|---|
| `src/lessons/l2-linear-regression.tsx` | Padrão de aula a espelhar |
| `src/lessons/py/l2.ts` | Padrão de Python/desafio |
| `src/LessonView.tsx` | Onde entra o botão/painel e o contexto do passo |
| `src/py/CodeEditor.tsx` | Fonte do código e da saída atuais |
| `vite.config.ts` | Registro do plugin |
| ref `system-design-practice/apps/app/server/{guard.ts,mentor/*}` | Padrão do servidor do tutor |

## Tasks
### T1 — Ferramentas de teste e PRNG compartilhado
- **Covers**: §17 infra, FR-8, A03
- **Files**: `package.json`, `pnpm-lock.yaml`, `vitest.config.ts` (new), `vitest.python.config.ts` (new), `tsconfig.json`, `src/data/rng.ts` (new), `src/data/rng.test.ts` (new), `src/lessons/py/rng.ts` (new), `scripts/python.check.ts` (new)
- **Mirror**: `src/data/apartments.ts` (funções puras); referência `package.json` (versões exatas)
- **Do**: devDeps `vitest@5.0.5`, `@types/node@26.6.6`; scripts `test`, `check:python`. `rng.ts`: `parkMiller(seed)` → `{ next(): number in [0,1), normal(): number }` (Irwin–Hall, 12 uniformes − 6), `round(x, d)`. `py/rng.ts`: o mesmo em Python como string `PY_RNG`. `python.check.ts`: para cada aula registrada com `python`/`challenge` + `solution` opcional, roda em subprocesso `MLLAB_PYTHON ?? python3` com `MPLBACKEND=Agg`; falha com o stderr.
- **Tests**: sequência fixa de `parkMiller(42)`; `normal()` com média ~0 em 10 000 amostras; Python imprime os mesmos 5 primeiros valores (no check:python).
- **Check**: `pnpm test` → verde; `pnpm check:python` → aulas atuais passam
- **Depends on**: —

### T2–T7 — Aulas (uma por task)
Cada uma: `src/data/<tema>.ts` + teste, `src/lessons/lN-<id>.tsx`, `src/lessons/py/lN.ts` (com `pythonN`, `challengeN` e `solutionN` para o check). Mirror: `src/lessons/l2-linear-regression.tsx:22-321`, `src/lessons/py/l2.ts`. 4 passos, 3 perguntas, ~10–12 min, texto curto, exemplos concretos.
- **T2 — `base-de-dados` "Montando uma base de dados"** (FR-1): app de namoro tipo Tinder; perfis + swipes → pares, `deu_match`; features (diferença de idade, distância, interesses em comum); armadilhas (vazamento, desbalanceamento).
- **T3 — `preparando-dados` "Limpando e preparando os dados"** (FR-2): pedidos de delivery; faltantes, texto inconsistente, outlier, one-hot de bairro, padronização; erro (min) de uma regressão linear muda a cada etapa.
- **T4 — `regressao-logistica` "Regressão logística"** (FR-3): prever match com os pares da T2; sigmoide, log-loss, limiar.
- **T5 — `arvores-de-decisao` "Árvores de decisão"** (FR-4): aprovar cartão num banco digital; split, Gini, profundidade × treino/teste, explicar a decisão.
- **T6 — `metricas` "Métricas de classificação"** (FR-5): fraude no cartão (PRNG); acurácia enganosa, matriz de confusão, precisão/recall, limiar com custo em R$.
- **T7 — `prevendo-mercado` "Prevendo o movimento do mercado"** (FR-6): pregões de uma ação fictícia (PRNG); retornos, defasagens, split temporal vs embaralhado, baseline, vazamento.
- **Tests (cada)**: funções de `src/data` (casos normais, bordas: vetor vazio, empate, limiar 0/1); `pnpm check:python` passa com a solução.
- **Check**: `pnpm typecheck && pnpm test && pnpm check:python`
- **Depends on**: T1

### T8 — Registrar módulos, glossário e textos
- **Covers**: FR-7, FR-9, G1, G3
- **Files**: `src/lessons/course.ts`, `src/Concepts.tsx`, `src/Quiz.tsx`, `src/course.test.ts` (new)
- **Mirror**: `src/lessons/course.ts:6-10`, `src/Concepts.tsx:12-33`
- **Do**: módulos 02 Dados do mundo real (T2, T3), 03 Classificação (T4, T5, T6), 04 Mercado financeiro (T7), 05 Redes neurais (soon). Exportar `CONCEPTS`. Fim do quiz sem aula seguinte: "Você terminou o curso disponível."
- **Tests**: toda aula com 4 passos, 4 pythons, 3 perguntas com `answer` válido, `minutes` ≤ 12, ids únicos; todo conceito aponta para aula e passo existentes.
- **Check**: `pnpm test`
- **Depends on**: T2–T7

### T9 — Guard do servidor
- **Covers**: A01, A02, A06, A09
- **Files**: `server/guard.ts` (new), `server/guard.test.ts` (new), `tsconfig.json` (include `server`)
- **Mirror**: ref `apps/app/server/guard.ts:1-94`
- **Do**: `Refusal`, `checkCaller(req, port)`, `checkMethod`, `readJsonBody(req, limit)`, `sendJson`, `logRefusal`, `clean`. Porta lida do `Host` permitido contra as portas do app (5174 dev, 4174 preview).
- **Tests**: remoto 403; Host alheio 403; POST sem Origin 403; Origin alheio 403; GET same-origin ok; content-type errado 415; corpo grande 413.
- **Check**: `pnpm test server`
- **Depends on**: T1

### T10 — Provedores (assinatura, API, falso)
- **Covers**: FR-12, FR-14, FR-15, A04, A05, A07
- **Files**: `server/tutor/provider.ts`, `server/tutor/cli-provider.ts`, `server/tutor/api-provider.ts`, `server/tutor/fake-provider.ts`, `server/tutor/providers.test.ts`, `package.json` (`@anthropic-ai/sdk@1.8.0`)
- **Mirror**: ref `server/mentor/provider.ts`, `cli-provider.ts` (sem MCP/validador), `api-provider.ts` (sem tool loop)
- **Do**: interface `TutorProvider { id; available(); stream(input, signal) }`; chunks `delta|heartbeat|usage|error`. CLI: `cliArgs(model, systemFile)` = `-p --tools "" --setting-sources "" --strict-mcp-config --disable-slash-commands --no-session-persistence --permission-mode dontAsk --max-turns 1 --model --effort low --system-prompt-file --output-format stream-json --include-partial-messages --verbose`; `subscriptionEnv`; `loggedInWithSubscription`; `chunkOf`; cwd privado `mkdtemp`. API: `apiParams` com `system` em cache, `output_config.effort: 'low'`, `max_tokens: 4000`, `betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`; `apiErrorCode`; `maxRetries: 0`.
- **Tests**: args exatos; env sem credenciais; status logado/deslogado/JSON inválido; `chunkOf` delta/result/erro 401/429; API: deltas repassados, recusa → `refusal`, erro de auth → `auth`, abort silencioso.
- **Check**: `pnpm test server`
- **Depends on**: T9

### T11 — Rotas do tutor e plugin Vite
- **Covers**: FR-12, FR-13, FR-17, FR-19, NFR-2, NFR-6, A06, A08, A09, A10
- **Files**: `server/tutor/prompt.ts`, `server/tutor/request.ts` (validação + montagem do prompt), `server/tutor/routes.ts`, `server/tutor/routes.test.ts`, `server/plugin.ts`, `vite.config.ts`
- **Mirror**: ref `server/mentor/chat-route.ts:status/chat`, `vite-plugin-practice.ts:practicePlugin`
- **Do**: `parseChatRequest(body)` com limites do PRD; `userTurn(context, message)` com o contexto em tags `<aula>`, `<passo>`, `<codigo>`, `<saida>`; status; chat SSE com `inFlight` por provedor, timeout de inatividade, corte de 12 000 caracteres, log de uma linha. Plugin com `MLLAB_TUTOR_MODEL` e `MLLAB_TUTOR_FAKE=1`.
- **Tests**: status com provedores falsos; 400/413/409/415; eventos em ordem; timeout; corte; fechar a conexão aborta; log sem conteúdo.
- **Check**: `pnpm test server && pnpm typecheck`
- **Depends on**: T10

### T12 — Painel do tutor no navegador
- **Covers**: FR-10, FR-11, FR-16, FR-18, FR-19, NFR-1, NFR-3, NFR-4
- **Files**: `src/tutor/context.ts` (+ test), `src/tutor/api.ts` (+ test), `src/tutor/TutorPanel.tsx`, `src/py/CodeEditor.tsx`, `src/LessonView.tsx`, `src/styles.css`
- **Mirror**: stores de `src/progress.ts:1-60`; UI de `src/Quiz.tsx`; classes de `src/styles.css`
- **Do**: `CodeEditor` publica `{code, output}` do passo num store (`setLive(key, …)`); `buildContext(lesson, step, stepText, live)`; `copyPrompt(context, question)`; `trimHistory`; `errorMessage(code)`; `parseSse(chunk buffer)`; `fetchStatus`/`streamChat` com `AbortController`. Painel lateral com estados do PRD §6; botão "Tirar dúvida" no cabeçalho da aula; texto do passo lido de `.step-text`.
- **Tests**: contexto contém aula/passo/código; corte de histórico; copiar; parser SSE com eventos partidos; mensagens de erro.
- **Check**: `pnpm typecheck && pnpm test && pnpm build`
- **Depends on**: T11, T8

### T13 — README
- **Covers**: DoD
- **Files**: `README.md`
- **Do**: módulos novos, tutor (como conectar), testes, check:python, estrutura.
- **Check**: leitura
- **Depends on**: T12

## Coverage
| PRD item | Task |
|---|---|
| FR-1..FR-6 | T2..T7 |
| FR-7, FR-9 | T8 |
| FR-8 | T1, T2..T7 |
| FR-10, FR-11, FR-16, FR-18, FR-19 | T12 (FR-19 também T11) |
| FR-12, FR-13, FR-17 | T10, T11 |
| FR-14, FR-15 | T10 |
| NFR-1, NFR-3, NFR-4 | T12 |
| NFR-2, NFR-6 | T11 |
| NFR-5 | T2..T7 |
| A01, A02 | T9, T10 |
| A03 | T1, T10 |
| A04, A05, A07 | T10, T11 |
| A06, A08, A09, A10 | T9, T11 |
| Authz: status / chat (permitido e recusados) | T9, T11 |
| §17 Python | T1, T2..T7 |

## Risks
| Risk | Where it bites | What to do if it does |
|---|---|---|
| Flag do `claude` não existe na 2.1.332 | T10 verificação real | Ajustar `cliArgs` ao `claude --help` e registrar desvio |
| Python local sem libs | T1 | venv no scratchpad com numpy/pandas/scikit-learn/matplotlib |
| Subagente sai do padrão | T2–T7 | Revisão minha antes do commit |

## Verification
PRD §18: `pnpm typecheck && pnpm test && pnpm build && pnpm check:python`; `grep -ri anthropic dist` vazio; `pnpm dev` + curl do status (same-origin e Origin alheio); uma pergunta real pelo provedor disponível.

## Implementation

**Branch**: `feature/aulas-praticas-e-tutor` · **Base**: `main` · **Date**: 2026-11-30

| Task | Commit | Check | Lint / Types / Tests |
|---|---|---|---|
| T1 | `95434c8` | ✅ check:python verde (paridade do sorteio TS/Python) | — / ✅ / ✅ |
| T2 | `cb750e8` | ✅ | — / ✅ / ✅ |
| T3 | `07262bb` | ✅ | — / ✅ / ✅ |
| T4 | `709bfd8` | ✅ | — / ✅ / ✅ |
| T5 | `d1281d2` | ✅ | — / ✅ / ✅ |
| T6 | `4e2121f` | ✅ | — / ✅ / ✅ |
| T7 | `158bf96` | ✅ | — / ✅ / ✅ |
| T8 | `150078d` | ✅ | — / ✅ / ✅ |
| T9 | `d144544` | ✅ | — / ✅ / ✅ |
| T10 | `9a57383` | ✅ | — / ✅ / ✅ |
| T11 | `302639f` | ✅ + chamada real pela assinatura | — / ✅ / ✅ |
| T12 | `a0a5d19`, `02ddfb7` | ✅ + verificação no navegador | — / ✅ / ✅ |
| T13 | `bcd7f07` | leitura | — |

Final: `pnpm test` 207 testes (12 arquivos), `pnpm check:python` 44, `pnpm typecheck` e `pnpm build` verdes. Não há linter configurado no projeto.

### Deviations
- **T2–T7** — escritos por subagentes em paralelo; eu revisei, registrei e commitei. Ordem de commit difere da numeração das aulas (T4 depende dos dados da T2, commitados antes).
- **T7** — a série de preços tem tendência que alterna a cada ~42 pregões (±0,3%/dia) em vez de "deriva pequena": num passeio aleatório puro o split embaralhado não fica melhor que o temporal, e o passo 3 precisa disso para ser verdade nos dados.
- **T12** — achado no navegador: a mensagem do tutor tinha a classe `tutor` e herdava `position: fixed` do painel; renomeado para `from-user`/`from-tutor`. Em telas ≥ 1100 px o painel empurra a aula.

### Definition of Done
- [x] Todo Must atende o critério de aceite — testes por FR + verificação manual
- [x] `pnpm typecheck`, `pnpm test`, `pnpm build` verdes
- [x] Snippets Python e desafios rodam (`pnpm check:python`, Python 3.15 local com numpy 2.5.5, pandas 3.1.1, scikit-learn 1.9.1)
- [x] Tutor verificado com `pnpm dev`: status, 403 para Origin alheio, resposta real em streaming pela assinatura, painel no navegador
- [x] README atualizado
- [ ] Provedor API com chave real — não testado (não há `ANTHROPIC_API_KEY` na máquina); coberto por testes com stream falso
- [ ] Python dentro do Pyodide — os snippets rodaram num Python local, não no navegador; versões do Pyodide podem diferir

### Verification
- `curl …/__mllab/tutor/status` → `{"subscription":true,"api":false,"model":"claude-opus-5-5"}`; POST com `Origin: https://evil.example` → 403 (logado).
- Pergunta real pelo painel na aula 04, passo 3: resposta em streaming citando os bairros e a variável `taxa_match` do código do passo.
- `dist/` não contém o SDK; só aparecem os textos de instrução que citam `ANTHROPIC_API_KEY`.

### Inherited failures
none (o projeto não tinha testes)
