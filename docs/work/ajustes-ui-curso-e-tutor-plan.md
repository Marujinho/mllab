# Plan: Ajustes de UI — trilha colapsável, modal de aula concluída, tutor mais limpo

**PRD**: `docs/work/ajustes-ui-curso-e-tutor-prd.md` · **Approval**: skipped (--auto) · **Date**: 2026-12-01

## Approach
Tudo no front-end, sem dependência nova, seguindo os padrões que já existem. O estado da trilha vira um módulo pequeno no molde de `src/theme/theme.ts`: leitura e escrita puras, com storage injetável e validação. O `LessonView` guarda esse estado como já faz com `tutorOpen`. Quando a trilha está escondida, ela não é renderizada e a grade cai para uma coluna. Um botão "Trilha" no cabeçalho da aula, ao lado de "Tirar dúvida", e um "Esconder" dentro da trilha repetem o par lançador/Fechar do tutor.

O modal de conclusão usa o `<dialog>` nativo com `showModal()`: o navegador já cuida do fundo, de deixar o resto da página inerte (o foco não sai do modal), do Esc via `cancel` e de devolver o foco ao fechar. O gatilho vem de `markDone`, que passa a devolver `true` só na transição para concluída. Assim, revisitar uma aula concluída nunca abre o modal, e a regra fica testável em node.

No tutor, o bloco de conexão e a dica saem do fluxo e viram um toast absoluto (`role="status"`) com timer de 4 s. O seletor de provedor, quando há dois, fica compacto no cabeçalho. Entra um `<hr>` depois do cabeçalho. O `.tutor` deixa de ser uma grade com linhas fixas e vira coluna flex, porque a contagem de filhos muda conforme o estado.

**Alternativas que perderam:**
- SweetAlert2 ou uma lib de toast: dependência nova e visual de fora (PRD NFR-4, A03).
- Modal feito com `div` e focus trap manual: mais código e mais chance de bug de foco que o `<dialog>`, já suportado por todos os navegadores atuais.
- Esconder a trilha só com CSS (`display:none`), mantendo-a montada: precisaria de `hidden`/`inert` para o teclado. Renderizar condicionalmente, como o tutor (`src/LessonView.tsx:192`), é mais simples.
- Calcular a conclusão comparando o progresso antes e depois dentro do `Quiz`: frágil ao remontar. O retorno de `markDone` é a fonte única.

## Decisions
| Decision | Chosen | Alternatives | Why | Asked / assumed |
|---|---|---|---|---|
| Onde mora o estado da trilha | `src/sidebar.ts` (`readSidebar`/`storeSidebar`, chave `mllab:sidebar`) | Dentro de `progress.ts`; hook global | Mesmo formato de `src/theme/theme.ts:3-35`, testável com storage falso | assumed |
| Controles da trilha | Botão "Trilha" no `lesson-title-row` + "Esconder" no `course-head` | Só um botão | Espelha o tutor (lançador + Fechar), como o PRD §6 descreve | assumed |
| Modal | `<dialog>` nativo + `showModal()` | Div + focus trap manual | Inércia, Esc e fundo vêm de graça | assumed |
| Gatilho da conclusão | `markDone` devolve `boolean` (true só na transição) | Comparar estado no componente | Fonte única, testável | assumed |
| Esc com modal e tutor abertos | `onKeyDown` do dialog chama `stopPropagation()` no Esc | Tutor checar `dialog[open]` | O listener do tutor está na `window` (`src/tutor/TutorPanel.tsx:98`); parar a propagação não impede o `cancel` nativo | assumed |
| Layout do tutor | `.tutor` em coluna flex, `.tutor-list { flex: 1; min-height: 0 }` | Recalcular `grid-template-rows` | Filhos condicionais deixam linhas fixas frágeis | assumed |
| Tempo do toast | 4000 ms | 3 s / 5 s | PRD FR-7 (~4 s) | assumed |

## Critical files
| File | Role in this change |
|---|---|
| `src/LessonView.tsx` | Trilha (`Sidebar`, linhas 10-75), layout, lançadores, renderização do tutor |
| `src/Quiz.tsx` | Gatilho da conclusão (linhas 11-14) e destino da próxima aula |
| `src/progress.ts` | `markDone` (linhas 38-42) passa a devolver se houve transição |
| `src/tutor/TutorPanel.tsx` | Cabeçalho, bloco de conexão (262-280), dica (284-289), Esc (88-99) |
| `src/styles.css` | `.course-layout` (204), `.course` (210), celular (1104), `.tutor` (1316), tutor aberto (1437) |
| `src/theme/theme.ts` | Padrão de storage a espelhar (6-35) |

## Tasks
### T1 — Estado persistido da trilha
- **Covers**: FR-2, A08, A10
- **Files**: `src/sidebar.ts` (new), `src/sidebar.test.ts` (new)
- **Mirror**: `src/theme/theme.ts:3-35`: `KEY` com prefixo `mllab:`, `browserStorage()` como padrão, `Pick<Storage, …>` injetável, try/catch silencioso.
- **Layer**: módulo de preferência do navegador, ao lado de `theme.ts`. Reusa `browserStorage` de `src/theme/theme.ts:6`.
- **Do**: `export type SidebarState = 'open' | 'closed'`; `readSidebar(storage = browserStorage()): SidebarState` devolve `'closed'` só se o valor salvo for exatamente `'closed'`, senão `'open'` (também com storage `null` ou que lança); `storeSidebar(state, storage = browserStorage()): void` com try/catch.
- **Tests**: valor `'closed'` → closed; `'open'` → open; ausente → open; lixo (`'x'`, `'{}'`) → open; storage `null` → open; `getItem` que lança → open; `storeSidebar` grava a chave `mllab:sidebar`; `setItem` que lança não propaga.
- **Check**: `pnpm vitest run src/sidebar.test.ts` → todos verdes
- **Depends on**: —

### T2 — Trilha colapsável no LessonView
- **Covers**: FR-1, FR-3, NFR-1, NFR-3
- **Files**: `src/LessonView.tsx` (edit), `src/styles.css` (edit)
- **Mirror**: `src/LessonView.tsx:79-83` (`tutorOpen` + `closeTutor` devolvendo o foco ao lançador) e `src/LessonView.tsx:117-124` (botão com `aria-expanded`/`aria-controls`).
- **Layer**: componente de tela. Usa `readSidebar`/`storeSidebar` de T1.
- **Do**:
  - `const [courseOpen, setCourseOpen] = useState(() => readSidebar() === 'open')`. Uma função `setCourse(open)` grava com `storeSidebar` e atualiza o estado. Ao esconder pelo botão de dentro, o foco vai para `#course-launcher` via `requestAnimationFrame`, como `closeTutor`.
  - `Sidebar` ganha `id="course"` e recebe `onHide`. Em `.course-head`, um `<button type="button" className="link-button">esconder</button>`.
  - No `lesson-title-row`, um grupo `.lesson-actions` com o novo `<button id="course-launcher" className="button" aria-expanded={courseOpen} aria-controls="course">Trilha</button>` antes de "Tirar dúvida".
  - `{courseOpen ? <Sidebar … /> : null}`. A classe do layout soma `course-hidden` quando está fechada.
  - CSS: `.course-layout.course-hidden { grid-template-columns: minmax(0, 1fr); }`; `.lesson-actions { display: flex; gap: 8px; flex-wrap: wrap; }`. No celular, a regra existente de 1 coluna continua valendo.
- **Tests**: a regra de persistência já é coberta por T1. Sem jsdom no projeto (`vitest.config.ts:5`), a interação é verificada no navegador.
- **Check**: `pnpm typecheck` → ok. `pnpm dev`, aula 04: esconder → ir à 05 → recarregar → continua escondida; 1280 px com o tutor aberto e 375 px sem scroll horizontal.
- **Depends on**: T1

### T3 — Transição de conclusão e destino do modal
- **Covers**: FR-4 (regra), FR-5 (regra)
- **Files**: `src/progress.ts` (edit), `src/progress.test.ts` (new), `src/completion.ts` (new), `src/completion.test.ts` (new)
- **Mirror**: `src/progress.ts:38-42` (mesma estrutura, só passa a devolver o resultado). Testes no estilo de `src/tutor/context.test.ts`.
- **Layer**: `progress.ts` continua sendo o único dono de `mllab:progress` (PRD §11). `completion.ts` é lógica pura de apresentação.
- **Do**:
  - `markDone(lessonId): boolean`: devolve `false` se já concluída, `true` depois de gravar. Os outros chamadores não mudam, porque só `Quiz.tsx:13` usa.
  - `completionAction(next?: { href: string; title: string }): { href: string; label: string }`: com `next` → `{ href: next.href, label: \`Próxima: ${next.title} →\` }`; sem → `{ href: hrefOf({ screen: 'home' }), label: 'Voltar ao início' }`.
- **Tests**: `markDone('x')` → true, de novo → false; depois de `resetProgress()` → true de novo; `completionAction` com e sem `next`; o `href` da home é `hrefOf({screen:'home'})`.
- **Check**: `pnpm vitest run src/progress.test.ts src/completion.test.ts` → verdes
- **Depends on**: —

### T4 — Modal de parabéns
- **Covers**: FR-4, FR-5, FR-6, FR-11, NFR-1, NFR-2, NFR-3, NFR-5, A05
- **Files**: `src/CompletionDialog.tsx` (new), `src/Quiz.tsx` (edit), `src/styles.css` (edit)
- **Mirror**: botões `.button`/`.button.primary` (`src/styles.css:142-160`); texto do título como nó React (sem HTML), como `src/tutor/TutorPanel.tsx:27-46`; listener de Esc do tutor (`src/tutor/TutorPanel.tsx:88-99`) como o motivo do `stopPropagation`.
- **Layer**: componente de apresentação. Usa `completionAction` de T3.
- **Do**:
  - `CompletionDialog({ lessonTitle, next, onClose })`: um `<dialog className="completion" aria-labelledby="completion-title" aria-modal="true">`. No `useEffect` de montagem chama `ref.current?.showModal()`; na desmontagem, `close()` se ainda estiver aberto. O evento `onClose` do dialog chama `onClose`. Clique com `e.target === ref.current` (o fundo) fecha. `onKeyDown`: Esc → `e.stopPropagation()`.
  - Conteúdo: `<h2 id="completion-title">Parabéns!</h2>`, `<p>Você concluiu <strong>{lessonTitle}</strong>.</p>` e, sem `next`, `<p className="muted">Você terminou todas as aulas disponíveis.</p>`. Botões: `<a className="button primary" href={action.href} autoFocus>{action.label}</a>` (o `onClick` fecha) e `<button className="button">Fechar</button>`.
  - `Quiz`: `const [celebrate, setCelebrate] = useState(false)`; effect `if (allRight && markDone(lesson.id)) setCelebrate(true)`; renderiza `{celebrate ? <CompletionDialog … onClose={() => setCelebrate(false)} /> : null}`. A linha "Aula concluída" existente fica (FR-11).
  - CSS: `.completion` centralizado (o padrão do dialog), `width: min(420px, calc(100vw - 32px))`, `background: var(--bg)`, `color: var(--text)`, `border: 1px solid var(--line-strong)`, `border-radius: 10px`, `padding: 24px`, texto centralizado, botões em linha com wrap. `.completion::backdrop { background: color-mix(in srgb, var(--bg) 60%, transparent); }`. Entrada com `@keyframes` só dentro de `@media (prefers-reduced-motion: no-preference)`.
- **Tests**: a regra é coberta em T3. Interação no navegador: o modal abre só na transição, Tab preso, Esc fecha só o modal com o tutor aberto, o foco volta.
- **Check**: `pnpm typecheck && pnpm test` → verdes. Navegador: passos 3, 4 e 5 da §Verification.
- **Depends on**: T3

### T5 — Tutor: toast de conexão, `<hr>` e seletor no cabeçalho
- **Covers**: FR-7, FR-8, FR-9, NFR-1, NFR-2, NFR-3, A05, A10
- **Files**: `src/tutor/TutorPanel.tsx` (edit), `src/styles.css` (edit)
- **Mirror**: o timer de `copied` em `src/tutor/TutorPanel.tsx:190-192`; o `select` atual (`src/tutor/TutorPanel.tsx:265-271`, CSS em `src/styles.css:1352-1358`); `.tutor-note`.
- **Layer**: componente do tutor. Nenhuma mudança em `api.ts`, `protocol.ts` ou no servidor.
- **Do**:
  - `const [toast, setToast] = useState(false)`. Um effect em `[ready]`: quando `ready` vira true → `setToast(true)` + `setTimeout(() => setToast(false), 4000)`, com limpeza no cleanup.
  - Remover o bloco `.tutor-conn` (262-280) e a dica do `.tutor-list` (284-289).
  - Com `ready && conn.status.subscription && conn.status.api`: o `<select>` compacto vai para o `tutor-head`, ao lado de "Fechar", com `aria-label="Provedor do tutor"`.
  - Logo depois do `</header>`: `<hr className="tutor-rule" />`.
  - Toast: `{toast && conn.kind === 'ready' ? <div className="tutor-toast" role="status"><strong>Conectado por {PROVIDER_LABEL[provider]}</strong> <span className="num">{conn.status.model}</span><p>Pergunte sobre este passo…(texto atual)</p></div> : null}`. Não move o foco.
  - CSS: `.tutor` troca `display: grid; grid-template-rows…` por `display: flex; flex-direction: column;` (mantém `gap`). `.tutor-list { flex: 1; min-height: 0; }`. `.tutor-rule { border: 0; border-top: 1px solid var(--line); margin: 0; }`. `.tutor-toast { position: absolute; top: 64px; left: 16px; right: 16px; z-index: 1; padding: 10px 12px; font-size: 12px; background: var(--surface); border: 1px solid var(--line-strong); border-radius: var(--radius); }`, com fade só sob `prefers-reduced-motion: no-preference`. Remover `.tutor-conn` (CSS morto).
- **Tests**: não há lógica nova pura (o timer e a renderização são UI). Os testes existentes do tutor (`src/tutor/*.test.ts`, `server/tutor/*.test.ts`) continuam verdes. Navegador com `MLLAB_TUTOR_FAKE=1`.
- **Check**: `pnpm typecheck && pnpm test` → verdes. Navegador: passo 6 da §Verification. `grep -rn dangerouslySetInnerHTML src` → vazio.
- **Depends on**: —

### T6 — Remover os links para Conceitos
- **Covers**: FR-10
- **Files**: `src/App.tsx` (edit)
- **Mirror**: —
- **Layer**: navegação. A rota (`src/routes.ts:15`) e `Screen` (`src/App.tsx:54`) ficam.
- **Do**: apagar o `<a className="button" …>Conceitos</a>` da home (`src/App.tsx:26-28`) e o `<a …>Conceitos</a>` do `top-nav` (`src/App.tsx:86-88`).
- **Tests**: nenhum novo (só remoção de markup). `src/course.test.ts` continua verde.
- **Check**: `grep -n "screen: 'concepts'" src/App.tsx` → só a linha do `case` no `Screen`. `#/conceitos` ainda abre.
- **Depends on**: —

## Coverage
| PRD item | Task |
|---|---|
| FR-1 | T2 |
| FR-2 | T1, T2 |
| FR-3 | T2 |
| FR-4 | T3, T4 |
| FR-5 | T3, T4 |
| FR-6 | T4 |
| FR-7 | T5 |
| FR-8 | T5 |
| FR-9 | T5 |
| FR-10 | T6 |
| FR-11 (Should) | T4 |
| NFR-1 | T2, T4, T5 |
| NFR-2 | T4, T5 |
| NFR-3 | T2, T4, T5 |
| NFR-4 | todos (nenhum `pnpm add`) |
| NFR-5 | T2, T4, T5 |
| A03 | todos; checado em review (`git diff -- package.json pnpm-lock.yaml`) |
| A05 | T4, T5 |
| A08 | T1 |
| A10 | T1, T5 (fluxo "none" do tutor inalterado) |
| Authorization matrix | sem linhas (nenhuma rota) |
| §17 testes unitários | T1, T3 |
| §17 manuais | §Verification |

## Risks
| Risk | Where it bites | What to do if it does |
|---|---|---|
| `showModal()` em `useEffect` roda duas vezes no StrictMode de dev | `src/CompletionDialog.tsx` | Chamar `showModal()` só se `!ref.current.open`, e `close()` no cleanup |
| `localStorage` do Node 23 (experimental) mexe no `progress.test.ts` | `src/progress.ts:7` | `read()`/`write()` já têm try/catch. Se ficar instável, chamar `resetProgress()` em `beforeEach` |
| Coluna flex do `.tutor` muda a altura do textarea ou da lista | `src/styles.css:1316` | Conferir no passo 6; `.tutor-input { flex: none }` se precisar |
| Toast sobre a primeira mensagem | `.tutor-toast` absoluto | Some em 4 s. Aceitável, porque a lista está vazia ao conectar |
| Clique no fundo: `e.target === dialog` também vale para cliques no padding do dialog | `CompletionDialog` | Envolver o conteúdo num `div` que preenche o dialog (`padding` no div, `padding: 0` no dialog) |

## Verification
`pnpm typecheck && pnpm test && pnpm build` verdes, `git diff main -- package.json pnpm-lock.yaml` sem mudança desta entrega e `grep -rn dangerouslySetInnerHTML src` vazio. Depois, no navegador, os passos 1–8 da PRD §18 com `MLLAB_TUTOR_FAKE=1 pnpm dev` em `http://127.0.0.1:5174`, em 1280 px e 375 px, temas claro e escuro, console sem erros.

## Implementation

**Branch**: `feature/ajustes-ui-curso-e-tutor` · **Base**: `feature/aulas-praticas-e-tutor` (PR #1 aberto; depois `main`) · **Date**: 2026-12-01

| Task | Commit | Check | Lint / Types / Tests |
|---|---|---|---|
| T1 | `aec6c82`, `be31744` (prettier) | ✅ 5 testes | — (sem script de lint) / ✅ / ✅ 382 |
| T2 | `f28983e` | ✅ navegador | — / ✅ / ✅ 382 |
| T3 | `3d7bbb4`, `be31744` (prettier) | ✅ 6 testes | — / ✅ / ✅ 388 |
| T4 | `0ba85b9`, `948b053` (fix) | ✅ navegador | — / ✅ / ✅ 388 |
| T5 | `4ec0601`, `6db6041` (fix) | ✅ navegador | — / ✅ / ✅ 388 |
| T6 | `7ae1b09` | ✅ `grep` + navegador | — / ✅ / ✅ 388 |

### Deviations
- **T2–T6**: a checagem no navegador foi feita numa passada única no fim, não depois de cada tarefa. Cada commit passou typecheck e testes antes do próximo.
- **T4**: o plano mandava chamar `close()` no cleanup. No StrictMode, isso dispara o evento `close` depois do remount e fecha o modal recém-aberto. O cleanup agora só devolve o foco, e o elemento anterior é capturado uma vez, num `useState`. Sair do DOM já tira o dialog do top layer.
- **T4**: sem `autoFocus` no link. O `showModal()` já foca o primeiro controle ("Próxima").
- **T5**: o plano dizia `top: 64px` no toast. Com o seletor de provedor, o cabeçalho quebra em várias linhas e o toast o cobria. Agora o toast fica num wrapper `.tutor-body` (relativo) junto com a lista, com `top: 0`, sempre abaixo do `<hr>`.
- **Prettier**: só os arquivos novos foram formatados. `TutorPanel.tsx`, `LessonView.tsx`, `Quiz.tsx`, `App.tsx` e `styles.css` já estavam fora do Prettier na base. Reformatar mexeria em linhas que não são desta entrega.

### Definition of Done
- [x] Todo Must atende ao critério: FR-1/2 (esconder → outra aula → recarregar: continua escondida; `mllab:sidebar=closed`; `aria-expanded=false`; foco no lançador), FR-3 (sem scroll horizontal com o tutor aberto), FR-4 (abre na conclusão; revisita não abre), FR-5 ("Próxima: Montando uma base de dados →" leva ao passo 1; PCA → "Voltar ao início" → `#`), FR-6 (`:modal` true, Esc real fecha só o modal com o tutor aberto, foco volta para a última opção, clique no fundo fecha), FR-7 (toast `role="status"` some em 4 s, lista vazia), FR-8 (`.tutor-head + hr`), FR-9 (seletor no cabeçalho com os dois provedores), FR-10 (0 links `#conceitos`; a rota continua)
- [x] `pnpm typecheck && pnpm test && pnpm build` verdes (388 testes)
- [ ] Verificação em 375 px: a janela do Chrome não desce de 606 px. Testei em 606 px, já no layout de celular (≤ 860 px), sem scroll horizontal. Os 375 px exatos não foram verificados
- [x] Temas claro e escuro: conferidos na tela. Console sem erros no fluxo completo
- [ ] `prefers-reduced-motion`: as animações estão dentro de `@media (prefers-reduced-motion: no-preference)` (código), mas não emulei a preferência no navegador
- [x] Nenhuma dependência nova: `git diff feature/aulas-praticas-e-tutor -- package.json pnpm-lock.yaml` vazio

### Verification
`pnpm typecheck` ✅ · `pnpm test` ✅ 388 passed · `pnpm build` ✅ · `grep -rn dangerouslySetInnerHTML src` vazio. Navegador: `MLLAB_TUTOR_FAKE=1 pnpm dev --port 5185` (a 5174 estava ocupada), passos 1–8 da PRD §18, com as exceções da DoD acima.

### Inherited failures
none
