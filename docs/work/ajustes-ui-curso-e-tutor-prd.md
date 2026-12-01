# PRD: Ajustes de UI — trilha colapsável, modal de aula concluída, tutor mais limpo

**Source**: `conversation` (pedido de 2026-12-01: trilha colapsável "da mesma forma que o tirar dúvida", modal de parabéns centralizado ao concluir a aula com botão para a próxima, texto de conexão do tutor virando toast, `<hr>` entre o cabeçalho do tutor e o chat; mensagem seguinte: "remove esse botão também de conceitos"; login e progresso por usuário foram para um PRD separado, escolha "Dois PRDs") · **Type**: feature · **Status**: READY · **Approval**: 2026-12-01 · **Standards**: owasp-top10-2025 · **Date**: 2026-12-01

## 1. Overview
Cinco ajustes de interface no MLLab, todos no front-end. (1) A trilha do curso, a coluna da esquerda da aula, pode ser escondida e mostrada de novo. (2) Ao concluir uma aula, um modal centralizado dá parabéns e oferece ir para a próxima. (3) O bloco "Conectado por … / modelo / Pergunte sobre este passo…" do tutor vira um toast pequeno que some sozinho. (4) Uma linha (`<hr>`) separa o cabeçalho do tutor da conversa. (5) Os links para a tela Conceitos saem da navegação. O objetivo é sobrar mais espaço para a aula e para a conversa, e a conclusão de uma aula ser um momento visível.

## 2. Problem
- A trilha (`src/LessonView.tsx:10`, `.course` com 260 px em `src/styles.css:206`) fica sempre aberta. Com o tutor aberto em telas ≥ 1100 px, que tira mais 400 px (`src/styles.css:1438`), a aula fica espremida.
- Concluir a aula hoje só troca uma linha no fim do quiz (`src/Quiz.tsx:59-72`). Fica fácil não perceber e não seguir para a próxima.
- O bloco de conexão (`src/tutor/TutorPanel.tsx:262-280`) e a dica de exemplo (`src/tutor/TutorPanel.tsx:284-289`) ocupam a área de conversa o tempo todo, mas só informam algo no momento em que o tutor conecta.
- O cabeçalho do tutor e a lista de mensagens não têm separação visual.
- A tela Conceitos não agrega para a pessoa neste momento (palavras dela).

## 3. Goals & Success Metrics
| Goal | Metric | Target | How it's measured |
|---|---|---|---|
| G1 Mais espaço para a aula | Trilha escondível e a escolha lembrada | Esconde e mostra em 1 clique; continua escondida após navegar e recarregar | Verificação no navegador (§18) |
| G2 Conclusão visível | Modal aparece ao concluir | 100% das conclusões novas; 0 nas aulas já concluídas antes | Teste da regra de exibição + navegador |
| G3 Chat com mais espaço | Bloco de conexão fora da área do chat | 0 px fixos de conexão/dica na lista após o toast sumir | Navegador |
| G4 Navegação enxuta | Links para Conceitos | 0 links na home e no topo | `grep` + navegador |

**Non-goals**: login, conta e progresso salvo no servidor (PRD separado, Vercel + banco); apagar a tela ou o glossário de Conceitos; trocar a lógica de conclusão (continua sendo acertar todas as perguntas, `src/Quiz.tsx:11-14`); biblioteca de modal ou toast (SweetAlert2 e similares).

## 4. Users & Personas
Quem faz o curso no navegador, em notebook (≥ 1100 px, com tutor ao lado) ou celular (≤ 860 px, trilha empilhada em cima da aula). Depois desta entrega, essa pessoa consegue dar foco total à aula, recebe um retorno claro ao terminar e tem uma conversa com o tutor sem texto fixo ocupando o espaço.

## 5. User Stories
- **US-1**: Como aluno, quero esconder a trilha do curso, para ter mais espaço para a aula e o laboratório.
- **US-2**: Como aluno, quero ver um parabéns quando concluo uma aula e ir direto para a próxima.
- **US-3**: Como aluno, quero saber que o tutor conectou sem que esse aviso ocupe o chat.
- **US-4**: Como aluno, quero o cabeçalho do tutor separado da conversa, para ler melhor.
- **US-5**: Como aluno, quero só a navegação que uso, sem o link para Conceitos.

## 6. User Flows
**Trilha.** Na aula, um botão no topo da trilha a esconde. Com ela escondida, um botão no lugar dela a mostra de novo. Os dois têm `aria-expanded` e `aria-controls`, como "Tirar dúvida" (`src/LessonView.tsx:117-124`). A escolha vale para todas as aulas e sobrevive a recarregar a página. Se o armazenamento do navegador estiver bloqueado, a escolha vale só nesta visita.

**Conclusão.** A pessoa acerta a última pergunta que faltava → a aula vira concluída → abre um modal centralizado com fundo escurecido: "Parabéns!", "Você concluiu {aula}." e dois botões, "Próxima: {título} →" (primário) e "Fechar". Na última aula: "Você terminou todas as aulas disponíveis." e "Voltar ao início" no lugar de "Próxima". Esc, "Fechar" ou clique no fundo fecham o modal e devolvem o foco para onde estava. Revisitar uma aula já concluída não abre o modal.

**Tutor.** Ao abrir o painel: "Procurando o tutor…" → conectou → aparece um toast pequeno com "Conectado por {provedor} · {modelo}" e a dica de exemplo, que some sozinho depois de alguns segundos. O seletor de provedor continua acessível quando os dois provedores existem (FR-9). Os estados de erro e de "nenhum login" (`src/tutor/TutorPanel.tsx:242-261`) continuam como estão: são instruções, não avisos.

## 7. Functional Requirements
| ID | Requirement | Priority | Story | Acceptance criteria |
|---|---|---|---|---|
| FR-1 | A trilha do curso deve ter um controle que a esconde e a mostra | Must | US-1 | Dado uma aula aberta, quando clico em esconder, então a trilha some e a aula ocupa a largura dela; quando clico em mostrar, ela volta. O botão tem `aria-expanded` com o valor certo e `aria-controls` apontando para a trilha |
| FR-2 | O estado da trilha deve persistir entre aulas e recarregamentos, por navegador | Must | US-1 | Escondo, vou para outra aula e recarrego → continua escondida. Com o `localStorage` bloqueado, nada quebra e o padrão é aberta |
| FR-3 | Esconder a trilha deve funcionar com o tutor aberto e no layout de celular (≤ 860 px) | Must | US-1 | Em 1280 px com o tutor aberto e em 375 px, esconder e mostrar funciona, sem scroll horizontal |
| FR-4 | Ao concluir uma aula (transição de não concluída para concluída), abrir um modal centralizado de parabéns | Must | US-2 | Acertar a última pergunta → o modal abre com o nome da aula. Abrir uma aula já concluída → o modal não abre |
| FR-5 | O modal deve oferecer ir para a próxima aula, ou voltar ao início na última aula | Must | US-2 | "Próxima: {título} →" navega para o passo 1 da próxima aula. Na aula 19, o botão é "Voltar ao início" e leva à home |
| FR-6 | O modal deve ser acessível: `role="dialog"`, `aria-modal`, título rotulado, foco preso nele, Esc/Fechar/clique no fundo fecham e devolvem o foco | Must | US-2 | Teclado sozinho: Tab circula só dentro do modal; Esc fecha; o foco volta para o elemento anterior |
| FR-7 | O bloco de conexão do tutor e a dica de exemplo saem da área fixa do painel e viram um toast que aparece ao conectar e some sozinho | Must | US-3 | Abrir o tutor conectado → o toast aparece com provedor, modelo e dica, e some em ~4 s sem clique. Depois disso, nada de conexão/dica ocupa a lista. O toast tem `role="status"` |
| FR-8 | Um `<hr>` entre o cabeçalho do tutor (eyebrow "Tutor" + aula · passo) e o resto do painel | Must | US-4 | O `<hr>` aparece logo abaixo de `.tutor-head`, no traço hairline do tema (`--line`), nos temas claro e escuro |
| FR-9 | Com os dois provedores disponíveis, a troca de provedor continua possível depois que o toast some | Must | US-3 | Com assinatura e API key ativas, consigo trocar o provedor sem reabrir o painel |
| FR-10 | Remover os links para Conceitos: o botão da home (`src/App.tsx:26`) e o item do menu do topo (`src/App.tsx:86`) | Must | US-5 | Nenhum link para `#/conceitos` na home nem no cabeçalho. A rota `#/conceitos` continua abrindo a tela |
| FR-11 | A linha "Aula concluída" no fim do quiz continua lá | Should | US-2 | Depois de fechar o modal, o resultado do quiz ainda mostra a conclusão e o botão da próxima |

## 8. Non-Functional Requirements
| ID | Category | Requirement | Acceptance criteria |
|---|---|---|---|
| NFR-1 | Accessibility | Controles novos operáveis por teclado, com nome acessível; o toast não rouba o foco | Navegação só por teclado em FR-1, FR-6 e FR-9; o foco continua no campo de pergunta quando o toast aparece |
| NFR-2 | Accessibility | Animações respeitam `prefers-reduced-motion` | Com redução de movimento ativa, modal, toast e trilha aparecem sem transição |
| NFR-3 | Visual | Mesma identidade: tokens de `src/theme/tokens.css`, traço hairline, sem cor nova, nos temas claro e escuro | Revisão visual nos dois temas |
| NFR-4 | Performance | Nenhuma dependência nova | `package.json` e `pnpm-lock.yaml` sem mudança |
| NFR-5 | i18n | Textos novos em pt-BR, no tom das aulas | Revisão |

## 9. Out of Scope
- Login e progresso por usuário: PRD separado (Vercel + banco).
- Apagar `src/Concepts.tsx`, a rota ou o glossário: o pedido é "por enquanto", então a tela fica alcançável pela URL.
- Toast para outras situações (erros do tutor, código rodado): só a conexão foi pedida.
- Trilha colapsável fora da tela de aula: a home não tem trilha.

## 10. Definition of Done
- [ ] Todo requisito Must atende ao critério de aceite
- [ ] `pnpm typecheck && pnpm test && pnpm build` verdes
- [ ] Verificação no navegador (§18) feita em 1280 px e 375 px, temas claro e escuro, sem erro no console
- [ ] Nenhuma dependência nova

## 11. Technical Context
**Stack & areas affected**: React 19.3.1, TypeScript 6.0.3, Vite 8.3.5, Vitest 5.0.5 (`package.json`). CSS puro com tokens (`src/styles.css`, `src/theme/tokens.css`). Arquivos tocados: `src/LessonView.tsx` (trilha, layout), `src/Quiz.tsx` (gatilho da conclusão), `src/tutor/TutorPanel.tsx` (toast, `<hr>`), `src/App.tsx` (links de Conceitos), `src/styles.css`. Provavelmente um módulo pequeno para o estado da trilha, no molde de `src/theme/theme.ts`.

**Conventions**:
- Armazenamento do navegador sempre por `browserStorage()` com try/catch e fallback silencioso: `src/theme/theme.ts:6-12`, `src/theme/theme.ts:26-35`, `src/progress.ts:7-29`. Chaves com prefixo `mllab:` (`src/progress.ts:4`, `src/theme/theme.ts:3`).
- Painel abre e fecha por estado no `LessonView`, com `aria-expanded`/`aria-controls` e foco devolvido ao lançador: `src/LessonView.tsx:79-83`, `src/LessonView.tsx:117-124`. Esc tratado em `src/tutor/TutorPanel.tsx:88-99`.
- Store externo com `useSyncExternalStore`: `src/progress.ts:53-61`.
- Testes: só lógica pura, ambiente `node`, `*.test.ts` (`vitest.config.ts:5-6`). Não existe teste de componente nem jsdom. Exemplo: `src/tutor/context.test.ts`.
- Comentários e textos em pt-BR (`src/tutor/TutorPanel.tsx:7`, `src/progress.ts:26`).

**Architecture rules**:
| Rule | Source |
|---|---|
| Progresso só por `markDone`/`useProgress`; nada escreve `mllab:progress` direto | `src/progress.ts:38-61` |
| Navegação por hash com `hrefOf` | `src/routes.ts`, `src/LessonView.tsx:147` |
| Próxima aula = `LESSONS[idx + 1]`, já passada ao `Quiz` | `src/LessonView.tsx:100`, `src/LessonView.tsx:143-149` |
| Texto do servidor sempre como texto React, nunca HTML | `src/tutor/TutorPanel.tsx:27` (comentário A05) |
| Reusar `.button`, `.button.primary`, `.link-button`, `.muted`, `.eyebrow` | `src/styles.css` |

**Blast radius**: o `.course-layout` (`src/styles.css:204`) é usado por toda tela de aula. Mudar a grade afeta as 19 aulas e a regra do tutor aberto (`src/styles.css:1437-1441`) e a do celular (`src/styles.css:1104-1112`). `Quiz` é compartilhado por todas as aulas. Quem nunca esconde a trilha nem abre o tutor só percebe o modal ao concluir e a ausência do link Conceitos.

**Data & contracts**: uma chave nova no `localStorage` para o estado da trilha (ex.: `mllab:sidebar`, valor `open`/`closed`). Nenhuma mudança no formato de `mllab:progress` nem na API do tutor (`/__mllab/tutor/*`).

**Constraints**: sem dependência nova (NFR-4). O modal não pode disparar em aula já concluída (a regra de transição vem do estado antes e depois de `markDone`).

**Dependencies**: None.

## 12. Security & Compliance

### OWASP Top 10:2025

| # | Category | Applies? | Requirement | How it's tested |
|---|---|---|---|---|
| A01 | Broken Access Control | No | Sem rota, sem dado privado, sem servidor novo | — |
| A02 | Security Misconfiguration | No | Nenhuma configuração de servidor ou header muda | — |
| A03 | Software Supply Chain Failures | Yes | Nenhuma dependência nova (sem SweetAlert2/toast libs) | `git diff main -- package.json pnpm-lock.yaml` vazio para esta entrega |
| A04 | Cryptographic Failures | No | Nenhum segredo ou dado sensível | — |
| A05 | Injection | Yes | O título da aula no modal e o modelo/provedor no toast são renderizados como texto React, sem `dangerouslySetInnerHTML` | `grep -rn dangerouslySetInnerHTML src` sem resultado |
| A06 | Insecure Design | No | Só apresentação; a regra de conclusão não muda | — |
| A07 | Authentication Failures | No | Login está no outro PRD | — |
| A08 | Software or Data Integrity Failures | Yes | O valor lido de `mllab:sidebar` é validado: qualquer coisa fora de `open`/`closed` vira o padrão (aberta) | Teste unitário com valor inválido, ausente e com storage que lança erro |
| A09 | Security Logging and Alerting Failures | No | Nada novo para registrar; nenhum `console.log` novo | Revisão do diff |
| A10 | Mishandling of Exceptional Conditions | Yes | Falha de `localStorage` (bloqueado/cheio) não quebra a tela; status do tutor ausente continua no fluxo "none" atual | Teste unitário com storage que lança erro; verificação com o tutor fora do ar |

### Authorization matrix
Nenhuma rota, job ou handler é adicionado ou alterado. Tudo roda no navegador, sobre dados do próprio navegador.

**Existing controls at risk**: renderização do texto do tutor como texto (`src/tutor/TutorPanel.tsx:27-46`). O toast não pode trocar isso por HTML.
**Secrets / PII touched**: None.

## 13. Do / Don't
- Do: seguir o padrão do "Tirar dúvida" para o botão da trilha (`aria-expanded`, `aria-controls`, foco devolvido).
- Do: disparar o modal só na transição para concluída.
- Don't: adicionar SweetAlert2 ou outra lib de modal/toast — dependência para ~100 linhas de UI (NFR-4, A03).
- Don't: apagar `Concepts.tsx`, a rota ou o glossário — o pedido é "por enquanto", e voltar atrás tem que ser só restaurar dois links.
- Don't: mover o progresso para outro lugar — isso é o PRD de login.

## 14. Risks & Caveats
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Modal abrir de novo ao revisitar ou ao remontar o `Quiz` | Média | Médio (irritante) | Regra de transição testada; o estado anterior vem do progresso, não do componente |
| Mudança na grade quebrar o layout com o tutor aberto ou no celular | Média | Médio | FR-3 verificado em 1280 e 375 px |
| Esc fechar modal e tutor juntos (os dois escutam `keydown` na `window`) | Média | Baixo | Com o modal aberto, ele trata o Esc primeiro; verificação com o tutor aberto |
| Toast sumir antes de leitor de tela anunciar | Baixa | Baixo | `role="status"` e ~4 s visível |
| Sem testes de componente no projeto: UI coberta só por verificação manual | Alta | Médio | Extrair as regras (persistência, gatilho do modal) para funções puras testadas |

## 15. Assumptions
| Assumption | Basis | If wrong |
|---|---|---|
| A trilha começa aberta e a escolha fica salva no navegador | "dá para esconder se eu quiser"; tema já é salvo assim (`src/theme/theme.ts`) | Trocar o padrão ou não persistir é uma linha |
| "Da mesma forma que o tirar dúvida" = botão que abre e fecha, não um drawer sobreposto | O tutor é aberto/fechado por botão (`src/LessonView.tsx:117-124`) | Se quiser a trilha como overlay, muda o CSS do FR-1 |
| O modal tem "Fechar" além de "Próxima" | Pedido: "se eu quiser ir para a próxima" implica poder não ir | Remover o botão Fechar |
| O toast aparece toda vez que o painel abre e conecta, não só na primeira vez | "só quando eu conectar"; o painel checa o status ao abrir (`src/tutor/TutorPanel.tsx:86`) | Lembrar por sessão é um flag em memória |
| A dica "Pergunte sobre este passo…" vai junto no toast | Faz parte do texto citado pela pessoa | Deixar a dica no chat vazio |
| Com dois provedores, o seletor fica compacto no cabeçalho do tutor | O pedido tira o bloco, mas trocar provedor é função existente | Pôr o seletor dentro do toast (mas ele some) |
| "Remove esse botão também de conceitos" = os dois links (home e topo), mantendo a tela | Só existem esses dois links (`src/App.tsx:26`, `src/App.tsx:86`) | Remover só um deles |

## 16. Open Questions
None.

## 17. Tests
- Unitário (`*.test.ts`, node): leitura e escrita do estado da trilha — valor válido, ausente, inválido, storage `null`, storage que lança (FR-2, A08, A10).
- Unitário: regra "deve abrir o modal" — não concluída → concluída abre; já concluída não abre; aula sem próxima devolve o alvo "início" (FR-4, FR-5).
- `src/course.test.ts` continua verde.
- Manual/navegador (§18) para FR-1, FR-3, FR-6, FR-7, FR-8, FR-9, FR-10, NFR-1, NFR-2.
- Nenhum fixture novo; o storage falso segue o `Pick<Storage, …>` de `src/theme/theme.ts:16-29`.

## 18. Verification
`pnpm typecheck && pnpm test && pnpm build`.

No navegador (`pnpm dev`, `http://127.0.0.1:5174`, e `MLLAB_TUTOR_FAKE=1 pnpm dev` para o tutor):
1. Aula 04 → esconder a trilha → ir para a aula 05 → recarregar: continua escondida. Mostrar de novo.
2. Repetir com o tutor aberto em 1280 px e em 375 px, sem scroll horizontal.
3. Zerar o progresso, abrir a checagem da aula 01, acertar as perguntas → modal com "Parabéns" e "Próxima: Regressão linear →" → clicar leva ao passo 1 da aula 02. Voltar à checagem da aula 01 → o modal não abre.
4. Na aula 19, concluir → "Voltar ao início" leva à home.
5. Modal só por teclado: Tab preso, Esc fecha, foco volta. Com o tutor aberto, Esc fecha só o modal.
6. Abrir o tutor (fake): toast com provedor, modelo e dica, que some sozinho; `<hr>` abaixo do cabeçalho; lista vazia sem texto fixo. Com os dois provedores, trocar o provedor.
7. Home e topo sem link para Conceitos; `#/conceitos` ainda abre a tela.
8. Temas claro e escuro, redução de movimento ativa, console sem erros.

## 19. Release Plan
- **Branch**: nova, `feature/ajustes-ui-curso-e-tutor`, a partir de `feature/aulas-praticas-e-tutor` (o PR #1 ainda está aberto e esta entrega depende do tutor e das aulas dele). O PR aponta para `feature/aulas-praticas-e-tutor` enquanto o #1 não entrar, e depois para `main`.
- **Milestones**: single release
- **Migrations / ordering**: nenhuma · **Config / secrets**: nenhum · **Feature flag**: none
- **Rollout**: tudo de uma vez · **Rollback**: `git revert` dos commits. A chave `mllab:sidebar` que sobrar é ignorada.
- **Post-launch**: G1–G4 pela verificação do §18 na revisão.
