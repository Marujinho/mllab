# PRD: Aulas práticas com exemplos reais + tutor com Claude

**Source**: `conversation` (pedido do usuário, 2026-11-30, + referência https://github.com/Marujinho/system-design-practice para o login do agente) · **Type**: feature · **Status**: READY · **Approval**: skipped (--auto) · **Standards**: owasp-top10-2025 · **Date**: 2026-11-30

> Repo sem git: inicializado com `git init` e commit de baseline `2556f96` antes de qualquer mudança (inclui as skills do spec-driven-design em `.claude/`).

## 1. Overview
O MLLab tem só o módulo 01 (Fundamentos, 3 aulas). Esta entrega continua o curso com aulas do mesmo tamanho (4 passos + checagem, ~10 min) que ensinam o necessário para alguém **fazer** coisas com ML, sempre com exemplos concretos da vida real (base de dados de um app de namoro tipo Tinder, tempo de entrega de delivery, aprovação de cartão, fraude, movimento de ação na bolsa). E adiciona um **tutor** dentro da aula: um chat com o Claude que conhece a aula, o passo e o código que a pessoa está editando, para tirar dúvidas enquanto estuda. O login segue o padrão do system-design-practice: a assinatura do Claude via `claude` instalado e logado, ou a `ANTHROPIC_API_KEY` do ambiente.

## 2. Problem
- O curso para no gradiente descendente: a pessoa não sabe montar uma base, preparar dados, classificar, medir um classificador nem lidar com série temporal — o mínimo para um projeto real.
- Dúvidas no meio da aula não têm para onde ir; hoje a pessoa sai do app e cola o código em outro chat, perdendo o contexto.

## 3. Goals & Success Metrics
| Goal | Metric | Target | How it's measured |
|---|---|---|---|
| G1 Continuar o curso com aulas práticas | Aulas novas publicadas na trilha | 6 aulas em 3 módulos novos | `LESSONS.length` = 9 em `src/lessons/course.ts` |
| G2 Exemplos sempre concretos | Aulas novas com cenário real nomeado nos dados e no texto | 6/6 | Revisão: cada aula tem dataset com colunas do domínio (ex.: `idade`, `distancia_km`, `deu_match`) |
| G3 Manter o tamanho das aulas | Passos por aula / minutos | 4 passos + checagem, 10–12 min | `steps.length === 4`, `minutes` ≤ 12 (teste) |
| G4 Tirar dúvida sem sair da aula | Tutor responde com o contexto do passo | Resposta em streaming com aula/passo/código no prompt | Teste do construtor de contexto + verificação manual com `pnpm dev` |
| G5 Python executável | Código de cada passo e desafio roda | 100% dos snippets novos rodam sem erro e cada desafio passa com a solução de referência | Script de verificação em Python local (numpy/pandas/sklearn) |

**Non-goals**: redes neurais (continuam "em breve"); conta/login próprio do MLLab; guardar conversas em disco; tutor que edita código ou roda ferramentas; tutor na versão estática publicada (lá só o modo "copiar pergunta").

## 4. Users & Personas
Pessoa iniciante/intermediária em ML que já fez o módulo 01, estudando sozinha no próprio computador (`pnpm dev`), com Claude Code instalado e logado na assinatura ou com uma API key. Depois desta entrega ela consegue montar uma base tabular a partir de eventos de um app, prepará-la, treinar e avaliar um classificador, evitar vazamento em séries temporais, e perguntar ao tutor sobre o passo onde está.

## 5. User Stories
- **US-1**: Como estudante, quero aprender a montar uma base de dados a partir de eventos de um app real (perfis e swipes de um app de namoro), para saber transformar dados brutos em exemplos com features e rótulo.
- **US-2**: Como estudante, quero limpar e preparar dados sujos (pedidos de delivery com valores faltando e categorias), para treinar um modelo com dados de verdade.
- **US-3**: Como estudante, quero prever uma categoria (vai dar match?, aprovar o cartão?) e entender probabilidade e limiar, para resolver problemas de classificação.
- **US-4**: Como estudante, quero medir um classificador num caso onde acurácia engana (fraude no cartão), para escolher a métrica certa.
- **US-5**: Como estudante, quero tentar prever o movimento de uma ação sem me enganar (split temporal, baseline, vazamento), para entender o que ML faz e não faz no mercado.
- **US-6**: Como estudante, quero abrir um chat dentro da aula e perguntar sobre o passo e o meu código, para tirar dúvidas sem perder o contexto.
- **US-7**: Como estudante, quero usar minha assinatura do Claude (ou minha API key) sem colar chave no navegador, para não expor credenciais.
- **US-8**: Como estudante sem tutor conectado, quero copiar a pergunta já com o contexto da aula, para colar em qualquer chat.

## 6. User Flows
**Aula nova**: trilha → aula → 4 passos (texto + figura isométrica | Laboratório / Python) → Checagem (3 perguntas + desafio Python). Igual às aulas atuais.

**Tutor**:
1. Na aula, botão **"Tirar dúvida"** abre um painel lateral (fecha com "Fechar" ou `Esc`).
2. O painel consulta o status do servidor local. Estados: *carregando*; *conectado* (mostra "Assinatura do Claude" ou "API key" com seletor quando os dois existem); *sem conexão* (explica como conectar: `claude` logado, ou `ANTHROPIC_API_KEY` no ambiente, e rodar com `pnpm dev`); *sem servidor* (versão estática: só "Copiar pergunta com contexto").
3. A pessoa escreve e envia (`Enter`; `Shift+Enter` quebra linha). A resposta chega em streaming; botão **Parar** interrompe.
4. Erros mostram mensagem curta em português (não logado/chave inválida, limite de uso, sobrecarga, tempo esgotado, resposta recusada, rede) e a pergunta continua no campo.
5. A conversa fica por aula, só na memória da página (some ao recarregar). "Limpar" zera.
6. "Copiar pergunta com contexto" sempre disponível.

## 7. Functional Requirements
| ID | Requirement | Priority | Story | Acceptance criteria |
|---|---|---|---|---|
| FR-1 | Módulo **02. Dados do mundo real** com a aula "Montando uma base de dados" (app de namoro: perfis + swipes → tabela de pares, rótulo `deu_match`) | Must | US-1 | Given a trilha, when abro a aula, then vejo 4 passos + checagem com dataset do app de namoro no Laboratório e no Python |
| FR-2 | Aula "Limpando e preparando os dados" (pedidos de delivery: faltantes, one-hot de bairro, escala; alvo = minutos de entrega) | Must | US-2 | Idem, com dados de delivery; o lab mostra o efeito de cada etapa no erro |
| FR-3 | Módulo **03. Classificação** com "Regressão logística" (prever match: sigmoide, probabilidade, limiar, log-loss) | Must | US-3 | Idem; slider de limiar muda a classificação dos pares |
| FR-4 | Aula "Árvores de decisão" (aprovar cartão num banco digital: renda, dívida, atrasos; pergunta por pergunta, Gini, profundidade e overfitting) | Must | US-3 | Idem; o lab mostra a árvore crescendo e o acerto em treino vs teste |
| FR-5 | Aula "Métricas" (fraude no cartão: matriz de confusão, acurácia enganosa, precisão, recall, limiar) | Must | US-4 | Idem; "chutar sempre não-fraude" mostra acurácia alta e recall 0 |
| FR-6 | Módulo **04. Mercado financeiro** com "Prevendo o movimento do mercado" (preços diários de uma ação: retornos, features de defasagem, split temporal, baseline, vazamento) | Must | US-5 | Idem; o lab compara o modelo com o baseline e mostra o "resultado bom demais" quando há vazamento |
| FR-7 | Toda aula nova tem 4 passos, 3 perguntas, Python por passo e um desafio com teste automático | Must | US-1..5 | Teste: `steps.length === 4`, `python.length === 4`, `quiz.length === 3`, `challenge.test` não vazio |
| FR-8 | Datasets das aulas são determinísticos (mesmos números no lab e no Python) | Must | US-1..5 | Teste: geradores devolvem o mesmo resultado em duas chamadas; snippets Python usam os mesmos números |
| FR-9 | Glossário (Conceitos) inclui os termos novos, cada um ligado ao passo onde aparece | Should | US-1..5 | Cada termo novo aponta para uma aula/passo existente (teste) |
| FR-10 | Botão "Tirar dúvida" na aula abre painel de chat com o tutor | Must | US-6 | Given uma aula, when clico, then o painel abre com foco no campo; `Esc` fecha |
| FR-11 | O pedido ao tutor leva o contexto: módulo, aula, passo (título e texto), código Python atual do passo e a última saída/erro, se houver | Must | US-6 | Teste do construtor de contexto: contém título da aula, do passo e o código editado |
| FR-12 | Servidor local `GET /__mllab/tutor/status` informa quais provedores estão disponíveis (`subscription`, `api`) e o modelo, sem fazer chamada paga | Must | US-7 | Teste: `claude auth status` logado em claude.ai → `subscription: true`; `ANTHROPIC_API_KEY` definida → `api: true` |
| FR-13 | `POST /__mllab/tutor/chat` responde em streaming (SSE: `start`, `delta`, `error`, `done`) pelo provedor escolhido | Must | US-6, US-7 | Teste com provedor falso: eventos na ordem; provedor indisponível → 409 |
| FR-14 | Provedor **assinatura**: roda o `claude` instalado em modo print, sem ferramentas, sem MCP, sem settings/CLAUDE.md, sem sessão salva, sem herdar `ANTHROPIC_API_KEY` | Must | US-7 | Teste dos argumentos e do ambiente do processo filho |
| FR-15 | Provedor **API**: SDK oficial `@anthropic-ai/sdk`, chave só do ambiente do servidor, `claude-opus-5-5`, streaming, fallback de recusa no servidor | Must | US-7 | Teste com stream falso: deltas repassados, recusa vira erro `refusal`, erros tipados mapeados |
| FR-16 | Erros do tutor viram mensagens em português e não apagam a pergunta | Must | US-6 | Teste do mapeamento código → mensagem |
| FR-17 | "Parar" interrompe a resposta e o processo/requisição a montante | Must | US-6 | Fechar a conexão aborta o provedor (teste com sinal) |
| FR-18 | Sem servidor (versão estática) ou sem provedor, o painel explica como conectar e oferece "Copiar pergunta com contexto" | Must | US-8 | Status 404/erro de rede → estado "sem servidor"; botão copia texto com contexto (teste da função) |
| FR-19 | Conversa por aula na memória; histórico enviado limitado às últimas trocas | Should | US-6 | Teste: histórico cortado em N mensagens e M caracteres |

## 8. Non-Functional Requirements
| ID | Category | Requirement | Acceptance criteria |
|---|---|---|---|
| NFR-1 | Performance | Nenhuma dependência nova no bundle do navegador; o SDK fica só no servidor | `pnpm build` não inclui `@anthropic-ai/sdk` no `dist` (grep) |
| NFR-2 | Reliability | Resposta sem chunk por 60 s é cortada com erro `timeout` | Teste com provedor parado e `idleMs` curto |
| NFR-3 | Accessibility | Painel com `role="dialog"`/`aria-label`, foco gerenciado, saída com `aria-live="polite"`, tudo por teclado | Revisão + teste de render |
| NFR-4 | i18n | Toda a UI e o tutor em português do Brasil | Revisão; prompt de sistema instrui pt-BR |
| NFR-5 | Consistência | Aulas novas usam os mesmos componentes (`StepLayout`, `Bars`, `Plot`, `Slider`, `Readout`) e o mesmo tom curto | Revisão |
| NFR-6 | Tamanho | Respostas do tutor limitadas (prompt pede curto; corte em 12 000 caracteres) | Teste do corte |

## 9. Out of Scope
- Redes neurais — módulo continua "em breve".
- Persistir conversas em disco — o MLLab guarda progresso só no `localStorage`; conversa é efêmera.
- API key digitada no navegador — expõe a chave; o padrão de referência usa só o servidor.
- Tutor na versão estática — não há servidor; fica o modo copiar.
- Dados de mercado reais baixados da internet — a aula usa uma série gerada e determinística com o formato de dados reais (OHLC diário); o texto diz como baixar dados reais.

## 10. Definition of Done
- [ ] Todo Must atende o critério de aceite
- [ ] `pnpm typecheck`, `pnpm test` e `pnpm build` verdes
- [ ] Todos os snippets Python novos rodam e os desafios passam com a solução de referência
- [ ] Tutor verificado com `pnpm dev`: status responde; uma pergunta real recebe resposta em streaming por pelo menos um provedor disponível na máquina
- [ ] README atualizado (aulas, tutor, como conectar)

## 11. Technical Context
**Stack & areas affected**: React 19.3.1, Vite 8.3.5, TypeScript 6.0.3, pnpm 9.15.4, Node 23.11 local. Sem testes hoje. Python roda no navegador via Pyodide (`src/py/worker.ts`). Toca: `src/lessons/*` (novas aulas e registro em `course.ts`), `src/data/*` (datasets novos), `src/Concepts.tsx`, `src/LessonView.tsx` (botão/painel), `src/Quiz.tsx` (texto final), `src/styles.css`, `vite.config.ts` (plugin do tutor), novo `server/`, `package.json`.

**Conventions**:
- Aula = `LessonDef` com `Body({step})` devolvendo `<StepLayout text figure lab />` por passo — `src/lessons/l2-linear-regression.tsx:22-321`, tipo em `src/lessons/types.ts:16-28`.
- Python por passo num arquivo `src/lessons/py/lN.ts` exportando `pythonN: string[]` e `challengeN: Challenge`; dados compartilhados como string — `src/lessons/py/l2.ts:1-95`, `src/lessons/py/data.ts:1-17`.
- Dados e matemática do lab em `src/data/*.ts` como funções puras — `src/data/apartments.ts`.
- Teste do desafio: `assert` com mensagem em português e `print("✓ …")` no fim — `src/lessons/py/l2.ts:83-95`.
- Estado de UI global simples com `useSyncExternalStore` + `browserStorage()` em try/catch — `src/progress.ts:1-60`, `src/lessons/StepLayout.tsx:9-38`.
- Comentários e textos em português; nomes de código em inglês.
- Servidor do tutor: **PROPOSED**, espelhando o system-design-practice (`apps/app/server/guard.ts`, `server/mentor/{provider,cli-provider,api-provider,chat-route}.ts`, `vite-plugin-practice.ts`): middleware Connect em plugin Vite para `configureServer` e `configurePreviewServer`.
- Testes: **PROPOSED** Vitest 5.0.5 (mesma versão do projeto de referência), arquivos `*.test.ts` ao lado do código.

**Architecture rules**:
- Conteúdo de aula fica nos arquivos da aula; matemática reutilizável em `src/data/` (`src/data/apartments.ts`).
- Reusar `Plot`, `Slider`, `Readout`, `makeScale` (`src/labs/Plot.tsx`), `Bars` (`src/figures/Bars.tsx`), `Callout`, `Formula`, `StepLayout` (`src/lessons/StepLayout.tsx`), `CodeEditor` (`src/py/CodeEditor.tsx`).
- Navegador nunca vê credenciais; todo acesso ao Claude passa pelo servidor local.

**Blast radius**: `vite.config.ts` ganha o plugin (afeta `dev` e `preview`; o `build` estático continua igual). `package.json`/`pnpm-lock.yaml` ganham `@anthropic-ai/sdk` (só servidor) e `vitest`, `@types/node` (dev). `LessonView` ganha o botão. `CodeEditor` passa a expor o código/saída atuais do passo para o tutor (leitura). Quem não usa o tutor não vê mudança além do botão.

**Data & contracts**:
- `GET /__mllab/tutor/status` → `{ subscription: boolean, api: boolean, model: string }`
- `POST /__mllab/tutor/chat` body `{ provider: 'subscription'|'api', message: string (1..4000), context: { module, lesson, step, stepTitle, stepText (≤6000), code (≤12000), output (≤4000) }, history: {role:'user'|'tutor', text}[] (≤12 itens, ≤4000 cada) }` → `text/event-stream` com `start`, `delta {text}`, `error {code}`, `done {interrupted}`.
- Sem migrações; sem dados persistidos novos.

**Constraints**: hash routing atual mantido; o app precisa continuar funcionando sem servidor (versão estática).

**Dependencies**: `claude` CLI (opcional, da pessoa) ou `ANTHROPIC_API_KEY` (opcional); CDN do Pyodide (já existente).

## 12. Security & Compliance

### OWASP Top 10:2025
| # | Category | Applies? | Requirement | How it's tested |
|---|---|---|---|---|
| A01 | Broken Access Control | Sim | Rotas do tutor só aceitam chamador em loopback, `Host` 127.0.0.1/localhost da porta, e `Origin` do próprio app em POST (CSRF de outra aba gastando a assinatura da pessoa) | Teste do guard: remoto → 403, Host estranho → 403, POST sem/com Origin alheio → 403, mesmo Origin → passa |
| A02 | Security Misconfiguration | Sim | Servidor só em `127.0.0.1` (já é); respostas com `Cache-Control: no-store` e `X-Content-Type-Options: nosniff`; `claude` filho sem ferramentas/MCP/settings | Teste dos headers e dos args do CLI |
| A03 | Software Supply Chain Failures | Sim | Versões exatas fixadas (`@anthropic-ai/sdk`, `vitest`, `@types/node`), lockfile commitado; SDK fora do bundle do navegador | Revisão do `package.json`; grep no `dist` |
| A04 | Cryptographic Failures | Sim | Chave da API só no ambiente do servidor; nunca no navegador, em log ou em resposta; o filho `claude` não herda `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN`/`CLAUDE_CODE_OAUTH_TOKEN` | Teste do ambiente filho; status não contém a chave |
| A05 | Injection | Sim | Prompt injection: código e texto do aluno vão como dado delimitado; o tutor não tem ferramentas (nada para injetar contra). Sem shell: `spawn` com array de argumentos, sem `shell: true`; prompt por stdin. Resposta renderizada como texto (sem `dangerouslySetInnerHTML`) | Teste: args sem interpolação de conteúdo do usuário; revisão do render |
| A06 | Insecure Design | Sim | Limites: corpo ≤ 64 KB, mensagem ≤ 4000, histórico ≤ 12, uma resposta por vez por servidor-provedor, corte de resposta em 12 000 caracteres | Testes de 413/409/corte |
| A07 | Authentication Failures | Sim | Status nunca faz chamada paga; `claude auth status --json` reduzido a um booleano (não repassa email/org); API sem retries automáticos para chave inválida falhar uma vez | Teste do parser de status; client com `maxRetries: 0` |
| A08 | Software or Data Integrity Failures | Sim | Corpo do chat validado (tipos, enum de provedor e de papéis); JSON inválido → 400 | Testes de validação |
| A09 | Security Logging and Alerting Failures | Sim | Uma linha por resposta (provedor, status, ms, tokens) e por recusa (método, caminho, motivo); nunca pergunta, resposta, código ou credencial; stderr do filho descartado | Teste do log |
| A10 | Mishandling of Exceptional Conditions | Sim | Timeout de inatividade, cliente que fecha aborta o provedor, erro antes do stream → JSON de erro, depois → evento `error` + `done`; processo filho sempre encerrado | Testes com provedor falso |

### Authorization matrix
| Route / handler | Who may call it | Tenant scope | Ownership | Parent ids | Business-state rules | Sibling that already guards this resource |
|---|---|---|---|---|---|---|
| `GET /__mllab/tutor/status` | Página do app no mesmo origin, via loopback | N/A (uma pessoa, local) | N/A | — | Não faz chamada paga | `system-design-practice/apps/app/server/guard.ts:checkCaller` (copiar loopback + Host + same-origin) |
| `POST /__mllab/tutor/chat` | Página do app no mesmo origin, via loopback, com `Origin` do app e `Content-Type: application/json` | N/A | N/A | — | Provedor precisa estar disponível; uma resposta por vez | Idem `checkCaller` + `readJsonBody` + `inFlight` de `chat-route.ts` |

**Existing controls at risk**: o servidor de dev do Vite passa a ter rotas que gastam dinheiro/assinatura — protegidas por A01.
**Secrets / PII touched**: `ANTHROPIC_API_KEY` (só lida no servidor); login da assinatura (só via `claude`); perguntas e código do aluno enviados à Anthropic quando a pessoa usa o tutor — o painel diz isso numa linha.

## 13. Do / Don't
- Do: exemplos com nomes e números concretos (idade, km, R$, minutos) — o pedido é "nada abstrato".
- Do: manter cada passo com texto curto (≤ ~4 parágrafos) como as aulas atuais.
- Don't: mostrar marcas como se fossem dados oficiais delas — os dados são simulados "como os de um app de namoro tipo Tinder"; dizer isso no texto.
- Don't: prometer lucro na aula de mercado — consequência: ensinar errado; a aula mostra por que é difícil.
- Don't: aceitar chave pelo navegador — consequência: vazamento da chave.

## 14. Risks & Caveats
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Flags do `claude` mudarem de versão | Média | Tutor por assinatura quebra | Args isolados numa função testada; erro vira mensagem clara; provedor API como alternativa |
| Snippet Python com erro só visto no navegador | Média | Aula quebrada | Verificação local de todos os snippets com Python + numpy/pandas/sklearn |
| Pyodide sem algum módulo usado | Baixa | Snippet falha | Usar só numpy, pandas, scikit-learn, matplotlib (já usados) |
| Custo do tutor | Média | Gasto inesperado | Esforço baixo, respostas curtas, histórico limitado, o painel indica o provedor |

## 15. Assumptions
| Assumption | Basis | If wrong |
|---|---|---|
| "Conectar um agente" = chat com Claude dentro da aula, com login via assinatura (`claude`) ou API key | Mensagem do usuário + projeto de referência indicado | Trocar o provedor; a UI continua |
| 6 aulas em 3 módulos cobrem "o necessário para fazer algumas coisas" | Pedido + módulos "em breve" já planejados (classificação) | Adicionar aulas depois; estrutura suporta |
| Modelo `claude-opus-5-5`, esforço `low` (chat de dúvidas) | Padrão do skill claude-api; chat responde bem em `low` | Ajustar por env `MLLAB_TUTOR_MODEL` |
| Dados simulados com formato real são aceitáveis | Ambiente sem rede no Pyodide para baixar dados; determinismo | Trocar por CSV real versionado |
| Vitest como test runner | Mesmo do projeto de referência; o repo não tinha testes | — |

## 16. Open Questions
None.

## 17. Tests
- Geradores de dados: determinismo, formato, faixas (todas as aulas novas).
- Matemática dos labs: sigmoide/log-loss, Gini/split da árvore, matriz de confusão/precisão/recall, retornos/defasagens/split temporal, imputação/one-hot/escala.
- Estrutura das aulas (FR-7) e glossário (FR-9).
- Tutor cliente: construtor de contexto, prompt para copiar, corte de histórico, mapeamento de erros, parser de SSE.
- Tutor servidor: guard (A01, A02, A06), validação do corpo (A08), status (FR-12, A07), rota de chat com provedor falso (FR-13, FR-17, NFR-2, NFR-6, A09, A10), args/ambiente do CLI (FR-14, A04, A05), parser de `stream-json`, provedor API com stream falso (FR-15).
- Python: script que roda todos os snippets novos e cada desafio com sua solução de referência.

## 18. Verification
- `pnpm typecheck && pnpm test && pnpm build`
- `grep -r "anthropic" dist/` → nada
- Python: `python3 scripts/check-python.py` (roda snippets e desafios) → tudo OK
- `pnpm dev` → `curl -s http://127.0.0.1:5174/__mllab/tutor/status -H 'Sec-Fetch-Site: same-origin'` → JSON com provedores; POST de outro Origin → 403; pergunta real pelo painel recebe resposta em streaming.

## 19. Release Plan
- **Branch**: `feature/aulas-praticas-e-tutor` a partir de `main`
- **Milestones**: single release
- **Migrations / ordering**: nenhuma
- **Config / secrets**: opcionais `ANTHROPIC_API_KEY`, `MLLAB_TUTOR_MODEL` (no ambiente de quem roda `pnpm dev`)
- **Feature flag**: none (o tutor só aparece funcional com servidor + provedor)
- **Rollout**: tudo de uma vez (app local)
- **Rollback**: `git revert` do merge; sem dados
- **Post-launch**: conferir G1–G5 na revisão
