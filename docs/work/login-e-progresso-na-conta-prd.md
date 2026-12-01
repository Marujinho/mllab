# PRD: Login com Google e progresso salvo na conta

**Source**: `conversation` (pedido de 2026-12-01: "deixa possível fazer um login, e aí o progresso da aula vai ficar salvo no meu usuário"; escolhas da pessoa: "Vercel + banco", "Dois PRDs", login "Google", cadastro "Qualquer pessoa", tutor "Só local", progresso local "Juntar") · **Type**: feature · **Status**: READY · **Approval**: 2026-12-01 · **Standards**: owasp-top10-2025, lgpd (Lei 13.709/2018, texto compilado em [planalto.gov.br](https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/L13709compilado.htm)) · **Date**: 2026-12-01

## 1. Overview
Hoje o MLLab guarda o progresso só no navegador (`localStorage`, `src/progress.ts:4`). Trocar de computador, limpar os dados do site ou usar o celular faz o progresso sumir. Esta entrega:
- publica o site na Vercel, pela primeira vez;
- adiciona login com Google e um banco Postgres (Neon, pelo Marketplace da Vercel);
- passa a salvar o progresso de cada aula (passos vistos, aula concluída, desafio resolvido) na conta, em qualquer aparelho.

Sem login, o site continua funcionando como hoje. O tutor continua só local.

## 2. Problem
- O progresso fica preso a um navegador. Ele se perde ao limpar os dados do site, numa aba anônima ou em outro aparelho, e não acompanha a pessoa entre o notebook e o celular.
- O site ainda não está publicado (não há `.vercel` no repositório), então hoje só roda em `pnpm dev`/`preview` na máquina da pessoa (`README.md`, seção Rodar).

## 3. Goals & Success Metrics
| Goal | Metric | Target | How it's measured |
|---|---|---|---|
| G1 Progresso acompanha a pessoa | Mesmo progresso em dois navegadores logados na mesma conta | 100% dos campos (vistos, concluída, desafio) | Verificação E2E (§18, passo 4) |
| G2 Nada se perde ao entrar | Progresso local presente na conta após o primeiro login | 100% das aulas locais aparecem na conta | Teste da regra de junção + E2E (§18, passo 3) |
| G3 Site publicado | URL de produção na Vercel servindo as 19 aulas | Disponível; login funcionando | Smoke test do `/deploy-work` |
| G4 Dados pessoais sob controle | Pessoa consegue apagar a conta e todos os dados dela | Apagar remove 100% das linhas da pessoa | Teste de integração contra o banco |
| G5 Quem não loga não perde nada | Fluxo sem login idêntico ao atual | Testes atuais verdes; E2E deslogado ok | `pnpm test` + §18, passo 1 |

**Non-goals**: tutor online (fica local; PRD à parte se um dia for API key em produção); salvar na conta o código digitado nos editores (`CodeEditor` guarda só em memória, `src/py/CodeEditor.tsx:51`); login por e-mail/senha ou outros provedores; perfis, ranking ou certificado; domínio próprio (usa `*.vercel.app`).

## 4. Users & Personas
- **Aluno com conta**: estuda em mais de um aparelho e quer continuar de onde parou.
- **Aluno sem conta**: entra, estuda e sai. Para ele nada muda.
- **Dona do projeto**: publica o site e configura Google, Neon e variáveis de ambiente uma vez.

## 5. User Stories
- **US-1**: Como aluno, quero entrar com minha conta Google, para não criar outra senha.
- **US-2**: Como aluno logado, quero que meu progresso fique salvo na conta, para continuar em outro aparelho.
- **US-3**: Como aluno que já estudava sem conta, quero que o progresso deste navegador vá para a conta quando eu entrar.
- **US-4**: Como aluno, quero sair da conta, e que outra pessoa no mesmo computador não veja meu progresso.
- **US-5**: Como aluno, quero apagar minha conta e meus dados quando quiser (LGPD art. 18, VI).
- **US-6**: Como aluno, quero saber que dados o site guarda e para quê, antes de entrar (LGPD art. 9).
- **US-7**: Como visitante sem conta, quero usar o site como hoje.
- **US-8**: Como dona do projeto, quero o site publicado na Vercel com o banco e o login configurados.

## 6. User Flows
**Entrar.** No cabeçalho, "Entrar com Google" → abre o Google → autoriza → volta para a mesma tela → o cabeçalho mostra o nome e o menu "Sair · Apagar conta" → o progresso local é somado ao da conta (G2) e a trilha mostra o resultado. Estados: carregando sessão (cabeçalho sem piscar o botão errado), erro do Google ou cancelamento (mensagem curta, segue deslogado).

**Estudar logado.** Ver um passo, concluir uma aula ou resolver um desafio grava na conta. A tela reage na hora, como hoje. O envio ao servidor acontece em segundo plano. Se falhar (sem rede, servidor fora), o progresso fica no navegador e é reenviado na próxima carga ou no próximo evento. Nada se perde e não há erro bloqueante.

**Outro aparelho.** Entrar com a mesma conta → a trilha mostra o progresso da conta.

**Zerar.** O "zerar" da trilha (`src/LessonView.tsx:77`), logado, zera a conta e o navegador. Deslogado, zera só o navegador, como hoje.

**Sair.** "Sair" encerra a sessão e limpa o progresso deste navegador, para a próxima pessoa no mesmo computador começar do zero.

**Apagar conta.** "Apagar conta" → confirmação explicando que é definitivo → apaga usuário, sessões, vínculo com o Google e progresso → sai da conta → aviso de conta apagada.

**Sem servidor.** No `pnpm dev` sem banco configurado ou num build estático sem API, o botão de entrar não aparece e o site funciona como hoje.

## 7. Functional Requirements
| ID | Requirement | Priority | Story | Acceptance criteria |
|---|---|---|---|---|
| FR-1 | Login com Google (OAuth 2.0 / OIDC) via Better Auth, com sessão por cookie | Must | US-1 | Clicar "Entrar com Google" → autorizar → voltar logado, com o nome no cabeçalho. Cancelar no Google → volta deslogado com mensagem |
| FR-2 | Qualquer conta Google pode criar conta no primeiro login | Must | US-1 | Uma conta Google nova entra e passa a ter um usuário no banco |
| FR-3 | Logado, cada evento de progresso (passo visto, aula concluída, desafio resolvido) é gravado na conta | Must | US-2 | Ver o passo 2 da aula 04 → `GET /api/progress` devolve `seen` com 1 para `base-de-dados` |
| FR-4 | Ao carregar logado, a trilha, a home e o stepper mostram o progresso da conta | Must | US-2 | Navegador B, logado na mesma conta, mostra o que foi feito no navegador A |
| FR-5 | No login, o progresso local é juntado ao da conta: união de `seen`; `done` e `challenge` verdadeiros em qualquer lado ficam verdadeiros | Must | US-3 | Local com aula X concluída e conta com aula Y → depois do login, X e Y concluídas na conta e na tela |
| FR-6 | O servidor só aceita progresso válido: aula existente no curso, passo dentro do número de passos da aula, campos e tamanhos conhecidos | Must | US-2 | `lessonId` desconhecido, passo negativo ou além do último, campo extra ou corpo acima do limite → 400, nada gravado |
| FR-7 | O progresso só avança pela API de eventos (passo visto, concluída, desafio). Desfazer é só pelo "zerar" | Must | US-2 | Um evento não consegue tirar `done` nem remover um passo de `seen` |
| FR-8 | "Zerar" logado apaga o progresso da conta e do navegador | Must | US-2 | Depois de zerar, `GET /api/progress` devolve `{}` e a trilha mostra 0/19 |
| FR-9 | "Sair" encerra a sessão no servidor e limpa `mllab:progress` do navegador | Must | US-4 | Depois de sair, o cookie de sessão é inválido no servidor (o mesmo cookie → 401) e a trilha mostra o progresso vazio |
| FR-10 | "Apagar conta" remove o usuário e tudo ligado a ele (sessões, contas OAuth, progresso), depois de uma confirmação | Must | US-5 | Depois de apagar, nenhuma linha com aquele `user_id` em nenhuma tabela; logar de novo cria uma conta nova vazia |
| FR-11 | Aviso de privacidade acessível a partir do botão de entrar e do rodapé: que dados, para quê, por quanto tempo, como apagar, quem é a controladora | Must | US-6 | Link visível antes do login; o texto cobre os itens do LGPD art. 9 da tabela §12 |
| FR-12 | Sem login, o progresso continua no `localStorage`, exatamente como hoje | Must | US-7 | Fluxo deslogado igual ao atual; `src/progress.test.ts` e os demais testes verdes |
| FR-13 | Sem API disponível (build estático, dev sem banco), o botão de entrar some e nada quebra | Must | US-7 | `pnpm build && pnpm preview` sem env do banco: site funciona, sem botão de entrar, sem erro no console |
| FR-14 | Falha ao gravar na conta não perde o progresso: fica no navegador e é reenviado depois | Must | US-2 | Com a API derrubada, concluir uma aula → aparece concluída; com a API de volta e a página recarregada → concluída na conta |
| FR-15 | Site publicado na Vercel com as funções de API, o banco Neon e as variáveis de ambiente | Must | US-8 | URL `*.vercel.app` abre as 19 aulas; login e progresso funcionam lá |
| FR-16 | O tutor no site publicado mostra o aviso atual de "precisa do servidor local" | Must | US-7 | Abrir "Tirar dúvida" em produção → a mensagem de `src/tutor/TutorPanel.tsx` para `conn.kind === 'none'` |
| FR-17 | `pnpm dev` continua servindo o tutor local e, com o banco configurado, também o login e a API | Should | US-8 | `pnpm dev` com `.env.local` preenchido: tutor e login funcionam no `127.0.0.1:5174` |

## 8. Non-Functional Requirements
| ID | Category | Requirement | Acceptance criteria |
|---|---|---|---|
| NFR-1 | Performance | A tela não espera a rede para mostrar progresso; o envio é assíncrono | Marcar passo/conclusão sem latência perceptível com a rede lenta (DevTools "Slow 3G") |
| NFR-2 | Performance | Carregar o progresso da conta é uma requisição só | Uma chamada `GET /api/progress` por carga da página |
| NFR-3 | Reliability | Gravação concorrente (duas abas, clique duplo) não perde nem desfaz progresso | Teste: dois eventos simultâneos para a mesma aula → os dois refletidos |
| NFR-4 | Scale | Funciona no plano gratuito de Vercel e Neon para centenas de usuários | ≤ 19 linhas de progresso por usuário; nenhuma consulta sem filtro por usuário |
| NFR-5 | Accessibility | Botões de entrar, sair e apagar conta operáveis por teclado, com nome acessível; confirmação de apagar com foco correto | Navegação só por teclado |
| NFR-6 | i18n | Textos novos em pt-BR, no tom do site | Revisão |
| NFR-7 | Bundle | O cliente de auth não pesa mais que ~30 kB gzip no bundle inicial | Comparar `pnpm build` antes e depois |

## 9. Out of Scope
- Tutor em produção: escolha "Só local"; seria um PRD próprio (custo de API, limite por usuário).
- Código dos editores na conta: fica em memória, como hoje.
- E-mail/senha, magic link ou outros provedores: escolha "Google".
- Domínio próprio, analytics e e-mails transacionais.
- Painel administrativo e exportação de dados (LGPD art. 18, V, portabilidade): o progresso já aparece na tela e o `GET /api/progress` devolve JSON. Uma exportação formal fica para quando houver pedido.

## 10. Definition of Done
- [ ] Todo requisito Must atende ao critério de aceite
- [ ] Toda linha da matriz de autorização (§12) com teste para o chamador permitido e para cada recusado
- [ ] Todas as linhas aplicáveis de OWASP e LGPD com o teste da coluna "How it's tested" passando
- [ ] `pnpm typecheck && pnpm test && pnpm build` verdes
- [ ] Deploy de preview na Vercel com login real pelo Google e progresso sincronizado entre dois navegadores
- [ ] Aviso de privacidade publicado e linkado
- [ ] Deploy de produção feito (portão humano no `/deploy-work`)

## 11. Technical Context
**Stack & areas affected**: React 19.3.1, Vite 8.3.5, TypeScript 6.0.3, Vitest 5.0.5, pnpm 9.15.4, Node 22.13+/24 (`package.json`, `.nvmrc`). Novos: Better Auth (lib de auth com adapter Postgres), driver Postgres do Neon (`@neondatabase/serverless`), Vercel Functions (Node) para `/api/*`, projeto Vercel e integração Neon pelo Marketplace. Áreas tocadas: `src/progress.ts` (passa a ter um sincronizador), `src/App.tsx` (cabeçalho com entrar/sair), `src/LessonView.tsx` ("zerar"), um módulo de cliente de auth, as funções de API, o schema/migrações, `vite.config.ts` (dev servindo a API) e o README.

**Conventions**:
- Erros do servidor como `Refusal(status, reason)` e respostas `sendJson` com `NO_STORE`: `server/guard.ts:9-17`; uso em `server/tutor/routes.ts:2-3`.
- Corpo JSON lido com limite (`readJsonBody`) e validação explícita: `server/guard.ts`, `server/tutor/request.ts` (`parseChatRequest`).
- Logs de recusa sem dados do usuário, só ASCII limitado: `server/guard.ts:27-29` (`clean`), `logRefusal`.
- Contrato cliente/servidor num módulo só de tipos e limites, importado pelos dois lados: `src/tutor/protocol.ts:1-4`.
- Storage do navegador sempre com `browserStorage()` e try/catch: `src/theme/theme.ts:6-12`, `src/progress.ts:7-29`.
- Store do progresso com `useSyncExternalStore`: `src/progress.ts:54-61`. Os chamadores (`markSeen`, `markDone`, `markChallenge`, `resetProgress`, `useProgress`) não mudam de assinatura: `src/LessonView.tsx:3`, `src/Quiz.tsx:5`, `src/App.tsx:7`.
- Testes em node com `*.test.ts`, dependências injetadas: `vitest.config.ts:5-6`, `server/tutor/routes.test.ts`, `server/tutor/providers.test.ts` (fakes de provider).
- Textos e comentários em pt-BR.

**Architecture rules**:
| Rule | Source |
|---|---|
| Handler fino: método, origem e corpo validados antes de qualquer efeito; erros viram `Refusal` | `server/tutor/routes.ts:35-41`, `server/guard.ts` |
| Contrato compartilhado em `src/**/protocol.ts`, sem dependência de servidor | `src/tutor/protocol.ts` |
| Só `src/progress.ts` lê e escreve `mllab:progress` | `src/progress.ts:4` |
| Ids das aulas e quantidade de passos vêm do curso (`LESSONS`, `lesson.steps`) | `src/lessons/course.ts:22-32`, `src/LessonView.tsx:101-104` |
| Reusar `guard.ts` (`Refusal`, `readJsonBody`, `sendJson`, `clean`, `logRefusal`) nas rotas novas, adaptando o que for específico de loopback | `server/guard.ts` |

`course.ts` importa os componentes React das aulas, então o servidor precisa de uma lista de ids e de passos que não arraste React. Como gerar essa lista é decisão do plano, com um teste garantindo que ela bate com `LESSONS`.

**Blast radius**:
- `src/progress.ts` é usado pela home, pela trilha, pelo stepper e pelo quiz. O comportamento deslogado tem que ser idêntico (FR-12).
- O cabeçalho (`src/App.tsx:62-90`) ganha entrar/sair para todos os visitantes.
- `package.json` e `pnpm-lock.yaml` ganham dependências novas (Better Auth, driver Neon e o que elas puxarem).
- `vite.config.ts` muda para o dev servir a API. O tutor local (`server/plugin.ts`) não pode quebrar.
- O build estático (`pnpm build`) continua funcionando sem env do banco (FR-13).

**Data & contracts**:
- Tabelas do Better Auth (`user`, `session`, `account`, `verification`) no Postgres, com o schema da versão fixada.
- Tabela nova `lesson_progress`: `user_id` (FK → `user`, `ON DELETE CASCADE`), `lesson_id` (texto), `seen` (`smallint[]`), `done` (bool), `challenge` (bool), `updated_at`. PK `(user_id, lesson_id)`.
- Migrações versionadas no repositório e aplicadas antes do deploy.
- API, sempre sobre a sessão, nunca com `user_id` vindo do cliente:
  - `GET /api/progress` → `Record<lessonId, { seen: number[]; done: boolean; challenge?: boolean }>`, o mesmo formato do `Progress` local (`src/progress.ts:5`);
  - `POST /api/progress/events` → `{ events: Array<{ lessonId; type: 'seen'; step } | { lessonId; type: 'done' } | { lessonId; type: 'challenge' }> }` (lote limitado);
  - `POST /api/progress/import` → um `Progress` inteiro, juntado ao da conta (FR-5);
  - `DELETE /api/progress` → zera;
  - `DELETE /api/account` → apaga a conta;
  - `/api/auth/*` → rotas do Better Auth.
- Compatibilidade: o formato de `mllab:progress` no navegador não muda.

**Constraints**: nenhuma consulta a `lesson_progress` sem `WHERE user_id = <sessão>`. Nenhum segredo no bundle do cliente. A escrita é monotônica (união), exceto zerar e apagar.

**Dependencies**:
- Conta Vercel da pessoa (projeto novo).
- Integração Neon pelo Marketplace (cria `DATABASE_URL`).
- Google Cloud: OAuth client com as URLs de callback de produção, preview e localhost (a pessoa cria).
- `BETTER_AUTH_SECRET` gerado.
- Vercel CLI (não instalada hoje).

## 12. Security & Compliance

### OWASP Top 10:2025

| # | Category | Applies? | Requirement | How it's tested |
|---|---|---|---|---|
| A01 | Broken Access Control | Yes | Toda rota `/api/progress*` e `/api/account` exige sessão válida e age só sobre o `user_id` da sessão; nenhum id de usuário aceito do cliente. Mutação de outra origem recusada | Testes de integração: sem cookie → 401; usuário A não vê nem altera o de B (dois usuários semeados); `Origin` de outro site num POST/DELETE → 403 |
| A02 | Security Misconfiguration | Yes | Cookie de sessão `HttpOnly`, `Secure` (prod), `SameSite=Lax`; `trustedOrigins` só com a URL do site; respostas da API com `Cache-Control: no-store`; nenhuma rota de debug | Teste dos headers `Set-Cookie` e `Cache-Control`; revisão da config do Better Auth |
| A03 | Software Supply Chain Failures | Yes | Só Better Auth e o driver Neon como dependências novas de runtime, versões exatas fixadas, lockfile commitado | `pnpm audit --prod` sem alto/crítico; diff do lockfile só com o pretendido |
| A04 | Cryptographic Failures | Yes | `BETTER_AUTH_SECRET` ≥ 32 bytes aleatórios, só em env da Vercel; conexão com o Neon via TLS (`sslmode=require`); nenhum token OAuth exposto ao cliente | Teste: o app não sobe sem secret ou com secret curto; `DATABASE_URL` com `sslmode=require`; `grep` no `dist/` sem nomes de env de servidor |
| A05 | Injection | Yes | Todo SQL parametrizado; `lessonId` validado contra a lista do curso; nome do Google renderizado como texto (sem `dangerouslySetInnerHTML`) | Teste com `lessonId` `"x'; drop table--"` → 400; `grep dangerouslySetInnerHTML src` vazio |
| A06 | Insecure Design | Yes | Progresso só avança por eventos (FR-7); lote e corpo com limites; apagar conta com confirmação | Teste: evento não desmarca `done`; lote acima do limite → 413/400 |
| A07 | Authentication Failures | Yes | Login só pelo fluxo OAuth do Better Auth com `state`/PKCE; sessão revogada no servidor ao sair; expiração de sessão definida; rate limit do Better Auth ligado | Teste: cookie de sessão após "sair" → 401; revisão da config de expiração e rate limit |
| A08 | Software or Data Integrity Failures | Yes | Corpos validados por schema estrito (campos extras recusados); progresso local importado passa pela mesma validação | Testes de `parse` com campos extras, tipos errados, passos fora do intervalo |
| A09 | Security Logging and Alerting Failures | Yes | Recusas (401/403/400) logadas com rota e motivo, sem e-mail, nome, token ou corpo; erros 5xx logados com id de requisição | Teste: `logRefusal` chamado nas recusas e sem PII na linha |
| A10 | Mishandling of Exceptional Conditions | Yes | Banco fora do ar → 503 sem detalhe interno; o cliente mantém o progresso local e reenvia (FR-14); sessão expirada → volta a deslogado sem perder o local | Teste: driver que lança → 503 com corpo genérico; E2E com a API derrubada |

### LGPD — Lei 13.709/2018 (texto compilado, Planalto)
Controladora: a dona do projeto, pessoa física, para um site educativo gratuito. Dados tratados: nome e e-mail vindos do Google, id da conta Google, sessões (IP e user-agent, se o Better Auth gravar) e o progresso nas aulas.

| # | Control | Applies? | Requirement | How it's tested |
|---|---|---|---|---|
| Art. 6, I–III (finalidade, adequação, necessidade) | Tratar só o necessário para a finalidade declarada | Yes | Guardar só nome, e-mail, id Google, sessão e progresso. Não guardar a foto do Google, nem tokens OAuth além do que o Better Auth exige para o login | Teste do schema/consulta: `user.image` nulo depois do login; revisão das colunas |
| Art. 6, VI (transparência) e art. 9 (informação ao titular) | Informar finalidade, forma e duração do tratamento, identificação da controladora, compartilhamento e direitos | Yes | Aviso de privacidade (FR-11) com: dados coletados, finalidade (salvar progresso), base legal, operadores (Vercel, Neon, Google), retenção, como apagar, contato | Revisão do texto contra os incisos do art. 9 |
| Art. 7 (bases legais) | Base legal para o tratamento | Yes | Base: execução de contrato/serviço pedido pelo titular (art. 7, V), já que a pessoa pede a conta para salvar o progresso. Declarada no aviso | Revisão do aviso |
| Art. 8 / art. 14 (consentimento; crianças e adolescentes) | Regras de consentimento e de menores | No | O tratamento não se baseia em consentimento (art. 7, V). O site não é dirigido a crianças; o aviso diz que é para maiores de 13 anos (a idade mínima da conta Google) | Revisão do aviso |
| Art. 15–16 (término e eliminação) | Eliminar os dados ao fim do tratamento | Yes | Apagar conta remove tudo (FR-10); sessões expiradas são removidas pelo Better Auth | Teste de integração: nenhuma linha com o `user_id` depois de apagar |
| Art. 18, II (acesso) | Titular acessa seus dados | Yes | O nome e o progresso aparecem na tela; `GET /api/progress` devolve tudo da conta | Teste de `GET /api/progress` |
| Art. 18, III (correção) | Corrigir dados | No | Nome e e-mail vêm do Google e se corrigem lá; o progresso se corrige estudando ou zerando | — |
| Art. 18, V (portabilidade) | Portabilidade | No (nesta entrega) | Ver §9 Out of Scope; o JSON de `GET /api/progress` cobre o mínimo | — |
| Art. 18, VI (eliminação) | Eliminar dados tratados | Yes | "Apagar conta" sem precisar de contato manual (FR-10) | Teste de integração (FR-10) |
| Art. 33 (transferência internacional) | Transferência para fora do Brasil | Yes | Vercel e Neon (servidores fora do Brasil) e Google: informados no aviso como operadores com transferência internacional | Revisão do aviso |
| Art. 37 (registro das operações) | Registro do tratamento | Yes | O próprio PRD e o aviso descrevem as operações; nada mais é necessário para controladora pessoa física de pequeno porte (Res. CD/ANPD nº 2/2022) | Revisão |
| Art. 46 (segurança) | Medidas técnicas contra acesso não autorizado | Yes | Coberto por A01, A02, A04 e A07 | Os testes de A01, A02, A04 e A07 |
| Art. 48 (comunicação de incidente) | Avisar ANPD e titulares em incidente relevante | Yes | O aviso de privacidade traz um contato. Logs de recusa (A09) permitem detectar abuso. Processo manual documentado no README | Revisão do README |

### Authorization matrix
| Route / handler | Who may call it | Tenant scope | Ownership | Parent ids | Business-state rules | Sibling that already guards this resource |
|---|---|---|---|---|---|---|
| `GET /api/progress` | Sessão válida | Só linhas com `user_id` da sessão | Implícita (filtro pela sessão) | — | — | Nenhum no servidor; o mais próximo é `server/guard.ts` (checa origem, método e corpo antes de agir). Regras copiadas: método e `no-store`. A checagem de loopback não se aplica (site público) e é trocada por sessão + origem |
| `POST /api/progress/events` | Sessão válida, mesma origem | `user_id` da sessão | Implícita | `lessonId` existe no curso | Só avança (FR-7); `step` < passos da aula; lote ≤ limite | Idem: método, origem, `readJsonBody` com limite, validação estrita como `parseChatRequest` |
| `POST /api/progress/import` | Sessão válida, mesma origem | `user_id` da sessão | Implícita | Todo `lessonId` existe | União; mesma validação dos eventos; tamanho ≤ limite | Idem |
| `DELETE /api/progress` | Sessão válida, mesma origem | `user_id` da sessão | Implícita | — | Apaga só as linhas da sessão | Idem |
| `DELETE /api/account` | Sessão válida, mesma origem | `user_id` da sessão | Implícita | — | Exige `{ confirm: true }` no corpo; revoga as sessões | Idem |
| `/api/auth/*` (Better Auth) | Público (fluxo OAuth) | — | — | — | `state`/PKCE, `trustedOrigins`, rate limit | Better Auth |

Cada linha vira teste para o chamador permitido e para cada recusado: sem sessão, sessão de outro usuário (sem efeito nos dados do primeiro), origem estrangeira e corpo inválido.

**Existing controls at risk**: o guard do tutor (`server/guard.ts`) só aceita loopback e a porta do servidor. Se as rotas novas reusarem o guard, a checagem de loopback não pode ser afrouxada para o tutor: o tutor continua só local. Ligar a API no `vite.config.ts` não pode expor `/__mllab/tutor/*` além do loopback.
**Secrets / PII touched**:
- PII: nome, e-mail e id Google, na tabela `user`/`account` do Neon.
- Segredos: `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` e `DATABASE_URL`, todos em env da Vercel e em `.env.local` (gitignored) no dev.
- Nada disso vai para logs ou para o bundle do cliente.

## 13. Do / Don't
- Do: filtrar toda consulta de progresso pelo `user_id` da sessão, no servidor.
- Do: manter o `localStorage` como fonte imediata da tela e a conta como fonte de verdade entre aparelhos (união).
- Do: fixar versões exatas das dependências novas.
- Don't: aceitar `userId` em corpo, query ou rota — vira IDOR (A01).
- Don't: guardar a foto ou os tokens do Google além do necessário — viola minimização (LGPD art. 6, III).
- Don't: expor o tutor (`/__mllab/tutor/*`) em produção — ele roda comandos locais e não tem auth.
- Don't: commitar `.env.local` nem colar segredos em logs, PR ou chat.

## 14. Risks & Caveats
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Better Auth + Vite (sem Next) na Vercel exigir montagem manual das rotas | Média | Médio | O plano valida com um spike antes; o Better Auth expõe um handler `Request → Response` padrão |
| Dev local precisar de `vercel dev` ou de middleware no Vite, conflitando com o tutor | Média | Médio | FR-17 é Should; o plano escolhe um caminho e testa o tutor junto |
| Redirect URIs do Google para previews (URL muda a cada deploy) | Alta | Baixo | Login real só em produção e numa URL de preview fixa (alias da branch); previews soltos ficam sem login |
| Lista de aulas do servidor divergir de `LESSONS` | Média | Alto (progresso recusado) | Teste que compara as duas |
| Corrida entre o import do login e eventos concorrentes | Baixa | Baixo | Escrita por união (`array_agg distinct`, `done OR excluded.done`) é comutativa |
| Custo/limites do Neon free (cold start ~1 s) | Média | Baixo | A tela não espera a rede (NFR-1) |
| Primeira publicação do site expõe tudo o que está no repositório | Baixa | Médio | O deploy publica só `dist/` + `api/`; revisar o que vai junto |

## 15. Assumptions
| Assumption | Basis | If wrong |
|---|---|---|
| Better Auth como lib de auth | Escolha "Google"; o descritivo da opção citava Better Auth; dados ficam no próprio Neon | Trocar por Auth.js muda o plano, não o PRD |
| Neon (Postgres) pelo Marketplace da Vercel | Escolha "Vercel + banco"; é o Postgres do Marketplace | Outro Postgres muda só o driver |
| Ao sair, o progresso do navegador é limpo | Computador compartilhado não deve mostrar o progresso de outra pessoa | Manter o local ao sair é uma linha |
| "Zerar" logado zera a conta também | O botão hoje zera "o progresso"; logado, o progresso é o da conta | Zerar só o local |
| Projeto Vercel novo, com URL `*.vercel.app` | Não há `.vercel` nem domínio no repositório | Domínio próprio é config de deploy |
| Controladora é a dona do projeto, pessoa física; contato no aviso | Projeto pessoal | Se houver empresa, o aviso muda |
| A foto do Google não é guardada | Minimização (art. 6, III); a UI não precisa dela | Guardar se quiser mostrar o avatar |
| Público a partir de 13 anos | Idade mínima de conta Google na maioria dos países | Ajustar o aviso |

## 16. Open Questions
None.

## 17. Tests
- **Unitários (node)**:
  - validação do contrato (eventos, import, limites, campos extras, `lessonId` fora do curso, passo fora do intervalo);
  - regra de união (local + conta);
  - lista de aulas do servidor = `LESSONS` (ids e número de passos);
  - sincronizador do cliente: fila, reenvio após falha, nada perdido;
  - `progress.ts` deslogado inalterado.
- **Integração (rotas + banco)**: cada linha da matriz de autorização (sem sessão 401, origem estrangeira 403, usuário A × B isolados), eventos monotônicos, eventos concorrentes, import, zerar, apagar conta em cascata, sessão revogada ao sair, banco fora → 503 genérico, headers (`no-store`, cookie). Precisa de um Postgres de teste: branch do Neon ou Postgres local via `DATABASE_URL` de teste. Isso ainda não existe e o plano define. Sessões semeadas sem passar pelo Google: fake de sessão ou criação direta pelo adapter.
- **Segurança**: `grep dangerouslySetInnerHTML src` vazio; `dist/` sem segredos; `pnpm audit --prod`.
- **E2E manual** (§18).

## 18. Verification
`pnpm typecheck && pnpm test && pnpm build`, mais a suíte de integração contra o banco de teste.

E2E num deploy de preview com URL fixa (e de novo em produção no `/deploy-work`):
1. Deslogado: estudar, concluir uma aula, recarregar → igual a hoje. O tutor mostra o aviso de servidor local.
2. Abrir o aviso de privacidade antes de entrar.
3. Com progresso local (2 aulas), entrar com Google → as 2 aulas estão na conta (`GET /api/progress`).
4. Noutro navegador, entrar com a mesma conta → o mesmo progresso. Concluir outra aula lá → recarregar o primeiro → aparece.
5. DevTools offline → concluir uma aula → online + recarregar → está na conta.
6. Zerar → 0/19 nos dois navegadores depois de recarregar.
7. Sair → trilha vazia; o cookie antigo dá 401.
8. Apagar conta → confirmar → nenhum dado no banco (consulta por `user_id`); entrar de novo → conta vazia.
9. `pnpm build && pnpm preview` sem env → sem botão de entrar, sem erros.

## 19. Release Plan
- **Branch**: `feature/login-e-progresso-na-conta`, a partir de `feature/aulas-praticas-e-tutor` (PR #1 aberto, já com o #2). O PR aponta para ela enquanto o #1 não entrar na `main`.
- **Milestones**: (1) API + banco + login funcionando em preview; (2) sincronização do progresso; (3) aviso de privacidade e apagar conta; (4) produção. Um único PR, sem produção antes do (3).
- **Migrations / ordering**: criar o projeto Vercel e a integração Neon → aplicar as migrações (tabelas do Better Auth + `lesson_progress`) no banco → configurar o env → deploy de preview → testes → produção. O código sem o banco cai no FR-13 (sem botão de entrar), sem quebrar.
- **Config / secrets**: `DATABASE_URL` (integração Neon), `BETTER_AUTH_SECRET` (gerado), `BETTER_AUTH_URL` (URL do site), `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` (a pessoa cria no Google Cloud). Todos em env da Vercel (Production e Preview) e em `.env.local` no dev. A pessoa cria o OAuth client e confirma a criação do projeto e da integração (são contas e recursos dela).
- **Feature flag**: none. A ausência de `DATABASE_URL`/`GOOGLE_CLIENT_ID` desliga o login (FR-13).
- **Rollout**: preview → produção, tudo de uma vez.
- **Rollback**: reverter o deploy na Vercel (instantâneo). As tabelas ficam. O site volta a ser só local e o progresso dos usuários continua no banco para quando voltar. Não há mudança de dados irreversível, exceto "apagar conta", que é intencional.
- **Post-launch**: G1–G5 pelo E2E do §18 em produção, no `/monitor-work`. Erros 4xx/5xx das funções nos logs da Vercel na primeira semana.
