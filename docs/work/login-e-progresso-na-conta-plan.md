# Plan: Login com Google e progresso salvo na conta

**PRD**: `docs/work/login-e-progresso-na-conta-prd.md` · **Approval**: skipped (--auto) · **Date**: 2026-12-01

> Escopo desta rodada (pessoa, 2026-12-01: "vai até o merge… só não vou fazer o deploy agora"): tudo até o merge, sem criar projeto Vercel, sem Neon e sem OAuth client do Google. FR-15 (site publicado) e o E2E com login real do Google (PRD §18, passos 3–8) ficam para o `/deploy-work`. Aqui eles são cobertos por testes de integração contra Postgres (PGlite) com sessões de teste.

## Approach
Uma API única, escrita como handler Web padrão (`(Request) => Promise<Response>`) em `server/account/`, que roda igual em três lugares: na Vercel (`api/index.ts` + rewrite de `/api/*`), no `pnpm dev` (middleware Vite com adaptador Node→Web, como o `tutorPlugin`) e nos testes (chamada direta). Dentro dela:
- o Better Auth (1.7.29) cuida de `/api/auth/*` (Google, sessão por cookie, rate limit);
- rotas próprias cuidam do progresso e da conta, com a validação no molde de `server/guard.ts` e `server/tutor/request.ts`.

O banco é acessado por Kysely, com o driver Neon serverless em produção e PGlite nos testes. Isso funciona porque o próprio Better Auth usa Kysely, e dá um dialeto por ambiente sem ramificação de teste no código de produção.

No cliente, `src/progress.ts` continua sendo a fonte imediata da tela e o único dono de `mllab:progress`. Um sincronizador novo, logado, manda o progresso local inteiro para `POST /api/progress`, que junta por união no servidor e devolve o resultado, e o cliente substitui o local por ele. Isso acontece no login, em cada carga e (com debounce) a cada mudança. Como a união é idempotente e comutativa, falha de rede só adia (FR-14) e duas abas não se atrapalham (NFR-3).

**Alternativas que perderam:**
- **Clerk ou Auth.js**: a pessoa escolheu Google com dados no próprio banco. O Better Auth tem adapter Kysely/Postgres e handler `Request → Response` sem Next.
- **Endpoint de eventos (`POST /api/progress/events`, PRD §11) além do import**: com no máximo 19 linhas por usuário, mandar o estado inteiro e unir no servidor é uma rota a menos, sem fila de eventos no cliente, com as mesmas garantias (só avança, FR-7). O formato vira `POST /api/progress` (o "import" do PRD). Desvio registrado nas Decisions.
- **Uma função Vercel por rota**: mais cold starts e config duplicada. Uma função com roteador interno espelha o `createTutorHandler`.
- **Postgres em Docker nos testes**: o Docker existe, mas o PGlite roda no processo do Vitest, sem serviço externo e rápido.

## Decisions
| Decision | Chosen | Alternatives | Why | Asked / assumed |
|---|---|---|---|---|
| Lib de auth | `better-auth@1.7.29` | Auth.js, Clerk | PRD §15; adapter Kysely; `auth.handler(Request)` | asked (PRD) |
| Acesso ao banco | `kysely@0.29.x` + `@neondatabase/serverless@1.2.2` (`Pool` → `PostgresDialect`) em prod; `@electric-sql/pglite@0.5.x` + `kysely-pglite-dialect@1.4.0` nos testes | `pg` + Postgres em Docker; Drizzle | O Better Auth já usa Kysely; um dialeto por ambiente, injetado | assumed |
| Contrato de escrita | `POST /api/progress` com um `Progress` inteiro, unido no servidor | Eventos + import (PRD §11) | Idempotente, uma rota, mesmas garantias de FR-5/7 e NFR-3 | assumed (desvio do contrato do PRD; os requisitos se mantêm) |
| Rotas | `GET /api/config`, `/api/auth/*`, `GET/POST/DELETE /api/progress`, `DELETE /api/account` | — | PRD §11 menos `events` | assumed |
| Vercel | `api/index.ts` (`export default { fetch }`) + `vercel.json` com rewrite `/api/:path*` → `/api` | Uma função por arquivo | Docs Vercel: handler Web em `/api`; um ponto de entrada | assumed; validar no deploy |
| Dev | Plugin Vite `accountPlugin` montando o handler quando `DATABASE_URL`, `BETTER_AUTH_SECRET` e `GOOGLE_*` existem (`loadEnv`); sem eles, a rota não existe | `vercel dev` | Mantém o `pnpm dev` com tutor, sem CLI (FR-17) | assumed |
| Detecção de login no cliente | `GET /api/config` → `{ login: true }`; 404, erro ou não-JSON → sem login | Variável de build | Build estático e dev sem env caem sozinhos no FR-13 | assumed |
| Lista de aulas do servidor | `src/lessons/catalog.ts` escrito à mão (`{ id, steps }`), sem React; teste compara com `LESSONS` | Gerar por script | Simples; o teste pega divergência (PRD §14) | assumed |
| Migrações | `server/db/migrate.ts`: `getMigrations(authOptions).runMigrations()` do Better Auth + `lesson_progress` via Kysely `ifNotExists`; `pnpm db:migrate` com `tsx@4.23.15` (dev) | SQL manual do schema do Better Auth | Schema do Better Auth fica certo pela própria lib | assumed |
| Sessões nos testes | Instância de teste com o plugin `testUtils` (`better-auth/plugins`): `ctx.test.saveUser`, `ctx.test.login` → cookies | Inserir linhas à mão | A lib recomenda uma instância só de teste; nada de branch de teste em produção | assumed |
| Foto do Google | `mapProfileToUser` devolve `image: null` | Guardar | LGPD art. 6, III | asked (PRD) |
| Sair | `authClient.signOut()` (revoga no servidor) + `clearLocalProgress()` | — | FR-9 | asked (PRD) |
| Apagar conta | Rota própria `DELETE /api/account` com `{ confirm: true }`: apaga `user` numa transação; `session`, `account` e `lesson_progress` saem por FK `ON DELETE CASCADE` (verificado em teste) | `deleteUser` do Better Auth | Controle do corpo, da origem e do log iguais às outras rotas | assumed |
| Aviso de privacidade | Tela `#privacidade` (rota nova em `src/routes.ts`) + link no cabeçalho, ao lado de "Entrar", e no rodapé | Página externa | Mesmo app, mesmo estilo | assumed |
| Confirmação de apagar conta | `<dialog>` nativo no molde de `src/CompletionDialog.tsx` | `window.confirm` | Acessível e no visual do site | assumed |

## Critical files
| File | Role in this change |
|---|---|
| `src/progress.ts` | Store do progresso; ganha `replaceProgress`, `clearLocalProgress` e um observador para o sync |
| `server/guard.ts` | `Refusal`, limites de corpo, `clean`, `logRefusal`, `NO_STORE` reusados na API |
| `server/tutor/routes.ts` + `server/plugin.ts` | Molde do handler com dependências injetadas e do plugin Vite |
| `server/tutor/request.ts` + `routes.test.ts` | Molde da validação estrita e dos testes de rota |
| `src/lessons/course.ts` | `LESSONS` contra o qual o catálogo é testado |
| `vite.config.ts` | Onde o plugin de dev entra, sem afetar o tutor |
| `src/App.tsx` | Cabeçalho (entrar, sair, apagar) e rota de privacidade |

## Tasks
### T1 — Dependências e spike de importação
- **Covers**: A03
- **Files**: `package.json`, `pnpm-lock.yaml` (edit)
- **Mirror**: versões exatas como as atuais (`package.json:15-30`)
- **Layer**: —
- **Do**: `pnpm add -E better-auth@1.7.29 kysely@<versão aceita pelo better-auth> @neondatabase/serverless@1.2.2` e `pnpm add -DE @electric-sql/pglite@<0.5.x mais recente> kysely-pglite-dialect@1.4.0 tsx@4.23.15`. Rodar `pnpm audit --prod`. Conferir que `better-auth`, `better-auth/react`, `better-auth/plugins` e `better-auth/db` importam com o `tsconfig.node.json` e o `tsconfig.json`.
- **Tests**: nenhum novo; suíte atual verde.
- **Check**: `pnpm typecheck && pnpm test && pnpm audit --prod` → verde, sem alto/crítico
- **Depends on**: —

### T2 — Catálogo das aulas sem React
- **Covers**: FR-6 (base), PRD §14 (divergência)
- **Files**: `src/lessons/catalog.ts` (new), `src/course.test.ts` (edit)
- **Mirror**: lista de módulos de `src/lessons/course.ts:22-30`; testes de `src/course.test.ts`
- **Layer**: dados estáticos compartilhados por cliente e servidor (só tipos e valores, como `src/tutor/protocol.ts`)
- **Do**: `export const CATALOG: ReadonlyArray<{ id: string; steps: number }>` com as 19 aulas. `steps` = `lesson.steps.length`; o último passo válido é `steps`, a checagem (`src/LessonView.tsx:102-104`). Mais `stepCountOf(id): number | undefined`.
- **Tests**: `CATALOG` tem os mesmos ids, na mesma ordem, e o mesmo `steps.length` de `LESSONS`; ids únicos.
- **Check**: `pnpm vitest run src/course.test.ts` → verde
- **Depends on**: —

### T3 — Contrato do progresso: validação e união
- **Covers**: FR-5, FR-6, FR-7, A05, A06, A08
- **Files**: `src/account/protocol.ts` (new), `src/account/protocol.test.ts` (new)
- **Mirror**: `src/tutor/protocol.ts` (tipos e `LIMITS` compartilhados); `server/tutor/request.ts` (`parseChatRequest`: estrito, `Refusal` 400/413); testes de `server/tutor/routes.test.ts:21-57`
- **Layer**: contrato puro, sem IO. O `Refusal` vem de `server/guard.ts`? Não: `src/` não importa `server/`, então a validação devolve `{ ok: true, value } | { ok: false, status: 400 | 413, reason }` e o servidor converte em `Refusal`.
- **Do**:
  - `type LessonProgress = { seen: number[]; done: boolean; challenge?: boolean }`; `type Progress = Record<string, LessonProgress>` (o mesmo formato de `src/progress.ts:5`, que passa a importar daqui).
  - `ACCOUNT_LIMITS = { body: 16 * 1024 }`.
  - `parseProgress(body)`: objeto simples; cada chave em `CATALOG`; `seen` array de inteiros únicos `0..steps`; `done` boolean; `challenge` boolean opcional; nenhum campo extra; no máximo 19 aulas.
  - `mergeProgress(a, b)`: união de `seen` ordenada; `done` e `challenge` por OR.
- **Tests**: válido passa; `lessonId` desconhecido, `"x'; drop table--"`, passo −1, passo `steps + 1`, passo 1.5, `seen` com repetido, `done: "true"`, campo extra, array no topo, `null` → 400; `mergeProgress` (união, OR, comutativa, idempotente, vazio).
- **Check**: `pnpm vitest run src/account/protocol.test.ts` → verde
- **Depends on**: T2

### T4 — Banco: schema, migração e repositório do progresso
- **Covers**: FR-3, FR-5, FR-7, FR-8, FR-10 (cascata), NFR-3, NFR-4, A01 (escopo por usuário), A05
- **Files**: `server/db/schema.ts`, `server/db/connect.ts`, `server/db/migrate.ts`, `server/account/progress-repo.ts`, `server/account/progress-repo.test.ts`, `server/db/test-db.ts` (helper de teste), `scripts/migrate.ts` (new); `package.json` (script `db:migrate`)
- **Mirror**: dependências injetadas como `TutorOptions` (`server/tutor/routes.ts:8-18`); fakes de teste como `server/tutor/fake-provider.ts`
- **Layer**: todo SQL fica em `progress-repo.ts`; ninguém fora dele consulta `lesson_progress`
- **Do**:
  - `schema.ts`: tipos Kysely de `lesson_progress` (`user_id text`, `lesson_id text`, `seen smallint[]`, `done boolean`, `challenge boolean`, `updated_at timestamptz`) e o mínimo de `user` usado.
  - `connect.ts`: `neonDialect(url)` (`Pool` do `@neondatabase/serverless`, exigindo `sslmode=require` na URL, A04).
  - `migrate.ts`: `migrate(db, authOptions)` roda `getMigrations(authOptions).runMigrations()` e cria `lesson_progress` (PK `(user_id, lesson_id)`, FK → `user(id)` `ON DELETE CASCADE`) com `ifNotExists`.
  - `progress-repo.ts`: `getProgress(db, userId)`; `mergeProgress(db, userId, progress)` com um único `INSERT … ON CONFLICT (user_id, lesson_id) DO UPDATE SET seen = ARRAY(SELECT DISTINCT unnest(lesson_progress.seen || excluded.seen) ORDER BY 1), done = lesson_progress.done OR excluded.done, challenge = lesson_progress.challenge OR excluded.challenge, updated_at = now()`, devolvendo `getProgress` depois; `clearProgress(db, userId)`; `deleteUser(db, userId)` numa transação.
  - `test-db.ts`: cria um PGlite em memória e migra.
  - `scripts/migrate.ts`: lê `DATABASE_URL` e migra (`pnpm db:migrate` → `tsx scripts/migrate.ts`).
- **Tests** (PGlite):
  - merge cria e une;
  - `done` não volta a false, `seen` não perde passo (FR-7);
  - dois merges simultâneos (`Promise.all`) refletem os dois (NFR-3);
  - usuário A não lê nem altera B;
  - clear só apaga as linhas do próprio usuário;
  - apagar o usuário apaga `session`, `account` e `lesson_progress` (0 linhas com o `user_id`);
  - migrar duas vezes não falha.
- **Check**: `pnpm vitest run server/account/progress-repo.test.ts` → verde
- **Depends on**: T1, T3

### T5 — Configuração do Better Auth
- **Covers**: FR-1, FR-2, A02, A04, A07, LGPD art. 6 III
- **Files**: `server/account/auth.ts`, `server/account/auth.test.ts`, `server/account/env.ts` (new)
- **Mirror**: `tutorProviders(env)` lendo `process.env` injetado (`server/plugin.ts:14-17`)
- **Layer**: config pura. Recebe dialeto e env, devolve a instância. Nada global.
- **Do**:
  - `readAccountEnv(env)` → `{ databaseUrl, secret, baseUrl, googleId, googleSecret } | null`. `null` se faltar qualquer um (FR-13). Lança se `BETTER_AUTH_SECRET` < 32 caracteres (A04).
  - `authOptions({ dialect, env })`:
    - `database: { dialect, type: 'postgres' }`, `baseURL`, `basePath: '/api/auth'`, `secret`, `trustedOrigins: [baseUrl]`;
    - `socialProviders.google` com `mapProfileToUser: () => ({ image: null })`;
    - `session.expiresIn` 30 dias, `updateAge` 1 dia;
    - `advanced.defaultCookieAttributes`: `httpOnly`, `sameSite: 'lax'`, `secure` quando a `baseUrl` é https;
    - `rateLimit.enabled: true`;
    - `telemetry: { enabled: false }`;
    - `emailAndPassword` desligado.
  - `createAuth(options) = betterAuth(options)`.
- **Tests**: env incompleto → `null`; secret curto → lança; opções com `trustedOrigins` = só a base, Google presente, `image: null` no map, e-mail/senha ausente; uma instância de teste (com `testUtils`) sobe contra o PGlite e `GET /api/auth/get-session` sem cookie → `null`.
- **Check**: `pnpm vitest run server/account/auth.test.ts` → verde
- **Depends on**: T4

### T6 — Rotas da conta (handler Web)
- **Covers**: FR-3, FR-4, FR-5, FR-6, FR-8, FR-9, FR-10, FR-13, NFR-2, A01, A02, A05, A06, A08, A09, A10, toda a matriz de autorização
- **Files**: `server/account/routes.ts`, `server/account/routes.test.ts` (new)
- **Mirror**: `createTutorHandler` (`server/tutor/routes.ts:28-41`): opções injetadas, `Refusal` → JSON, `logRefusal` (`server/guard.ts:31-41`), `NO_STORE` (`server/guard.ts:91-94`), limite de corpo como `readJsonBody` (`server/guard.ts:69-89`, aqui sobre `Request`)
- **Layer**: HTTP. Delega a `progress-repo.ts` e ao `auth`; nenhum SQL aqui.
- **Do**: `createAccountHandler({ auth, db, baseUrl, log }) => (req: Request) => Promise<Response>`:
  - `GET /api/config` → `{ login: true }`.
  - `/api/auth/*` → `auth.handler(req)`.
  - Outras rotas, nesta ordem:
    1. método permitido (405);
    2. em não-GET, `Origin` igual à origem de `baseUrl` (403);
    3. sessão via `auth.api.getSession({ headers })` (401);
    4. corpo `application/json` (415), até `ACCOUNT_LIMITS.body` (413), `parseProgress` (400);
    5. a ação, sempre com `session.user.id`.
  - Rotas: `GET /api/progress` → `getProgress`; `POST /api/progress` → `mergeProgress` → 200 com o progresso unido; `DELETE /api/progress` → `clearProgress` → 204; `DELETE /api/account` com corpo `{ confirm: true }` estrito → `deleteUser` → 204; o resto → 404.
  - Erro inesperado → 503 `{ error: 'indisponível' }`, sem detalhe, e log com rota e um id aleatório da requisição (A10, A09).
  - Respostas com `NO_STORE`. Logs sem e-mail, nome, cookie ou corpo.
- **Tests** (PGlite + instância de teste com `testUtils`; usuários A e B semeados):
  - cada rota sem cookie → 401;
  - POST/DELETE com `Origin` de outro site → 403, e sem `Origin` → 403;
  - A não lê nem zera o progresso de B; o corpo não aceita `userId` (campo extra → 400);
  - `lessonId` inválido → 400 e nada gravado; corpo > limite → 413; content-type errado → 415;
  - `DELETE /api/account` sem `confirm` → 400; com `confirm` → 204 e 0 linhas;
  - depois do `sign-out`, o mesmo cookie → 401 (FR-9);
  - repo que lança → 503 genérico e `log` chamado sem PII;
  - `Cache-Control: no-store` presente;
  - rota desconhecida → 404; método errado → 405.
- **Check**: `pnpm vitest run server/account/routes.test.ts` → verde
- **Depends on**: T5

### T7 — Wiring: Vercel, dev e configuração
- **Covers**: FR-13, FR-15 (preparo), FR-16, FR-17, A02, Existing controls at risk (tutor só loopback)
- **Files**: `api/index.ts` (new), `vercel.json` (new), `server/account/plugin.ts` (new), `server/account/node-adapter.ts` + `node-adapter.test.ts` (new), `vite.config.ts` (edit), `tsconfig.node.json` (edit: incluir `api`), `vitest.config.ts` (edit: incluir `api/**/*.test.ts` se houver), `.env.example` (new), `.gitignore` (edit: `.env*.local`, `.vercel`)
- **Mirror**: `tutorPlugin` (`server/plugin.ts:20-37`), `configureServer`/`configurePreviewServer`
- **Layer**: composição. É o único lugar que lê `process.env` e escolhe o dialeto.
- **Do**:
  - `api/index.ts`: `readAccountEnv(process.env)`. Se `null`, todo pedido → 404. Senão, cria o handler uma vez (dialeto Neon) e exporta `default { fetch }`.
  - `vercel.json`: `{ "rewrites": [{ "source": "/api/:path*", "destination": "/api" }] }`. `buildCommand` e `outputDirectory` ficam com o preset Vite.
  - `node-adapter.ts`: `IncomingMessage` → `Request` (método, URL absoluta com o Host, headers, corpo com limite) e `Response` → `ServerResponse` (status, headers incluindo vários `Set-Cookie`, corpo).
  - `plugin.ts`: `accountPlugin(env)` monta em `/api/` só se `readAccountEnv(env)` não for `null`.
  - `vite.config.ts`: `defineConfig(({ mode }) => …)` com `loadEnv(mode, process.cwd(), '')` passado ao `accountPlugin`. O `tutorPlugin` fica igual e continua só no loopback.
  - `.env.example` com os nomes, sem valores.
- **Tests**: adaptador: método, URL, headers, corpo, dois `Set-Cookie` preservados, corpo acima do limite → 413. Plugin com env vazio não registra middleware. `api/index.ts` com env vazio → 404.
- **Check**: `pnpm typecheck && pnpm test && pnpm build`. Depois `pnpm dev` sem env: `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5174/api/config` → 404, e o tutor continua respondendo `/__mllab/tutor/status`.
- **Depends on**: T6

### T8 — Cliente: sessão e sincronização do progresso
- **Covers**: FR-3, FR-4, FR-5, FR-9, FR-12, FR-13, FR-14, NFR-1, NFR-2, NFR-7, A10
- **Files**: `src/progress.ts` (edit), `src/progress.test.ts` (edit), `src/account/client.ts`, `src/account/sync.ts`, `src/account/sync.test.ts` (new)
- **Mirror**: `useSyncExternalStore` de `src/progress.ts:54-61`; `fetchStatus` do tutor (`src/tutor/api.ts`) para chamada que pode falhar e devolver `null`
- **Layer**: `progress.ts` continua o único dono de `mllab:progress`. O sync só usa as funções públicas dele.
- **Do**:
  - `progress.ts`: importar `Progress` de `src/account/protocol.ts`; `replaceProgress(p)` (grava e notifica); `clearLocalProgress()` (= `resetProgress` local); `onProgressChange(fn)` (assinatura para o sync, além de `useProgress`). As assinaturas atuais não mudam.
  - `client.ts`:
    - `fetchAccountConfig()` → `true` só para 200 com JSON `{ login: true }`;
    - `authClient = createAuthClient({ basePath: '/api/auth' })` (`better-auth/react`), criado só se o login existir;
    - `useAccount()` → `{ state: 'off' | 'loading' | 'out' | 'in', name? }`;
    - `signIn()` → `authClient.signIn.social({ provider: 'google', callbackURL: location.href })`;
    - `signOut()` → `authClient.signOut()` e depois `clearLocalProgress()`;
    - `deleteAccount()` → `DELETE /api/account`, depois `clearLocalProgress()` e sessão encerrada.
  - `sync.ts`: `startSync({ fetch, getLocal, replace, onChange })`:
    - logado: no início, `POST /api/progress` com o local e `replace(resposta)`;
    - em cada mudança, debounce de 800 ms e o mesmo POST;
    - falha de rede ou 5xx: nada muda localmente, tenta de novo na próxima mudança ou carga;
    - 401: para o sync.
  - `resetAccountProgress()`: `DELETE /api/progress`; só zera o local se der 2xx, senão devolve erro para a UI.
- **Tests** (fetch falso):
  - login junta (o POST leva o local; o `replace` recebe o unido);
  - mudança dispara um POST só depois do debounce;
  - rede falha → o local fica e a próxima mudança reenvia tudo;
  - 401 para o sync;
  - `fetchAccountConfig` com 404, HTML ou rede caída → `false`;
  - `progress.ts` deslogado igual (testes de `markDone` atuais continuam);
  - `replaceProgress`/`clearLocalProgress` notificam os assinantes.
- **Check**: `pnpm vitest run src/account/sync.test.ts src/progress.test.ts` → verde. `pnpm build`: o chunk inicial cresce ≤ 30 kB gzip (NFR-7), comparando a saída do `vite build` antes e depois.
- **Depends on**: T3, T7

### T9 — Interface: entrar, sair, apagar conta, zerar e aviso de privacidade
- **Covers**: FR-1, FR-8, FR-9, FR-10, FR-11, FR-13, FR-16, NFR-5, NFR-6, LGPD art. 7, 9, 14, 33, 48 (aviso)
- **Files**: `src/account/AccountMenu.tsx`, `src/account/DeleteAccountDialog.tsx`, `src/Privacy.tsx` (new); `src/App.tsx`, `src/routes.ts`, `src/LessonView.tsx`, `src/styles.css`, `src/course.test.ts` ou um teste de rotas (edit)
- **Mirror**: `src/CompletionDialog.tsx` (dialog nativo, foco inicial no botão seguro, foco devolvido); `src/Concepts.tsx` (tela de texto); `src/theme/ThemeToggle.tsx` (botão no cabeçalho); `parseHash`/`hrefOf` (`src/routes.ts:12-37`)
- **Layer**: apresentação. Usa só `src/account/client.ts` e `src/progress.ts`.
- **Do**:
  - `AccountMenu` no cabeçalho, antes do `ThemeToggle`:
    - `off` → nada;
    - `loading` → espaço reservado (sem piscar);
    - `out` → "Entrar com Google" + link "Privacidade";
    - `in` → nome (texto) e botões "Sair" e "Apagar conta".
  - Erro de login, quando a URL de volta traz `?error=`: mensagem curta e o resto continua.
  - `DeleteAccountDialog`: texto do que é apagado e que é definitivo, foco inicial em "Cancelar", "Apagar conta" em destaque de perigo (`--state-critical`), status enquanto apaga, erro inline.
  - `Privacy` em `#privacidade`. Texto com:
    - dados coletados (nome, e-mail, id Google, sessão, progresso);
    - finalidade e base legal (art. 7, V);
    - operadores e transferência internacional (Vercel, Neon, Google; art. 33);
    - retenção (até apagar a conta; sessões expiram em 30 dias);
    - como apagar;
    - controladora e contato (placeholder `{contato}` lido de `import.meta.env.VITE_PRIVACY_CONTACT`; sem ele, "pelo repositório do projeto");
    - idade mínima de 13 anos;
    - incidentes (art. 48).
  - Rodapé simples com o link "Privacidade".
  - `LessonView`: "zerar" logado chama `resetAccountProgress()`; se falhar, mostra "não deu para zerar agora" ao lado.
  - O tutor não muda (FR-16 já vale: em produção, `/__mllab/tutor/status` dá 404 e cai em `conn.kind === 'none'`).
- **Tests**: `parseHash('#privacidade')` e `hrefOf` (novo caso em teste de rotas). O resto é UI verificada no navegador (sem jsdom no projeto, `vitest.config.ts:5`).
- **Check**: `pnpm typecheck && pnpm test && pnpm build`; navegador deslogado: sem env, sem botão de entrar (FR-13), e a tela de privacidade abre pelo rodapé
- **Depends on**: T8

### T10 — Documentação de operação
- **Covers**: FR-15 (preparo), LGPD art. 37 e 48, PRD §19 Config
- **Files**: `README.md` (edit)
- **Mirror**: seção "Rodar" do `README.md`
- **Layer**: —
- **Do**: seção "Conta e progresso na nuvem":
  - variáveis (`.env.example`) e de onde vêm;
  - criar o OAuth client no Google (callback `{BASE}/api/auth/callback/google`);
  - Neon pelo Marketplace;
  - `pnpm db:migrate`;
  - comportamento sem env (FR-13);
  - processo manual em caso de incidente (art. 48: avaliar, avisar ANPD e titulares, registrar).
- **Tests**: —
- **Check**: revisão; os comandos citados existem em `package.json`
- **Depends on**: T7

## Coverage
| PRD item | Task |
|---|---|
| FR-1 | T5, T8, T9 |
| FR-2 | T5 |
| FR-3 | T4, T6, T8 |
| FR-4 | T6, T8 |
| FR-5 | T3, T4, T8 |
| FR-6 | T2, T3, T6 |
| FR-7 | T3, T4 |
| FR-8 | T4, T6, T8, T9 |
| FR-9 | T6, T8, T9 |
| FR-10 | T4, T6, T9 |
| FR-11 | T9 |
| FR-12 | T8 |
| FR-13 | T5, T7, T8, T9 |
| FR-14 | T8 |
| FR-15 | T7, T10 (preparo); publicação no `/deploy-work` |
| FR-16 | T9 (verificado; sem mudança) |
| FR-17 (Should) | T7 |
| NFR-1 | T8 |
| NFR-2 | T8 (um POST por carga, que já devolve o progresso) |
| NFR-3 | T4 |
| NFR-4 | T4, T6 |
| NFR-5 | T9 |
| NFR-6 | T9 |
| NFR-7 | T8 |
| A01 | T4, T6 |
| A02 | T5, T6, T7 |
| A03 | T1 |
| A04 | T4, T5 |
| A05 | T3, T4, T6 |
| A06 | T3, T6 |
| A07 | T5, T6 |
| A08 | T3, T6 |
| A09 | T6 |
| A10 | T6, T8 |
| LGPD art. 6 I–III | T5 (`image: null`), T4 (colunas) |
| LGPD art. 6 VI / art. 9 / art. 7 / art. 14 / art. 33 | T9 |
| LGPD art. 15–16, 18 VI | T4, T6, T9 |
| LGPD art. 18 II | T6 (`GET /api/progress`) |
| LGPD art. 37, 48 | T10 |
| LGPD art. 46 | T4, T5, T6 |
| Matriz: `GET /api/progress` (permitido, sem sessão, outro usuário) | T6 |
| Matriz: `POST /api/progress` (permitido, sem sessão, origem estrangeira, corpo inválido, outro usuário) | T6 |
| Matriz: `DELETE /api/progress` | T6 |
| Matriz: `DELETE /api/account` (com/sem confirm, origem, sessão) | T6 |
| Matriz: `/api/auth/*` | T5 (config), T6 (sign-out revoga) |
| §17 unitários | T2, T3, T5, T7, T8 |
| §17 integração | T4, T6 |
| §17 segurança (`grep`, `dist/` sem segredos, audit) | T1, verificação final |

## Risks
| Risk | Where it bites | What to do if it does |
|---|---|---|
| A API do Better Auth 1.7 difere do esperado (`getMigrations`, `testUtils.login`, `mapProfileToUser`, cookies) | T4–T6 | Spike no T1/T4 lendo os `.d.mts`. Se uma peça não existir, ajustar só o ponto local e registrar como desvio |
| `kysely-pglite-dialect` exige PGlite ≤ 0.5 | T1, T4 | Fixar a última 0.5.x |
| O PGlite não suportar algo do SQL de união | T4 | É Postgres real (WASM); se faltar, reescrever com `array_agg(DISTINCT …)` |
| Rewrite `/api/:path*` → `/api` não preservar o path no `request.url` | Produção | Validar no `/deploy-work` (preview). Alternativa: `api/[...path].ts` |
| O client do Better Auth pesa mais que 30 kB | T8 | Carregar o client por `import()` dinâmico só quando `/api/config` diz que há login |
| Adaptador Node→Web perder `Set-Cookie` múltiplos | T7 | Coberto por teste; usar `headers.getSetCookie()` |
| Sem Google nesta rodada, o fluxo OAuth real não é exercitado | Até o deploy | Integração cobre sessão e rotas; o E2E real fica registrado como pendente no `/deploy-work` |

## Verification
1. `pnpm typecheck && pnpm test && pnpm build` verdes, com as suítes de integração (PGlite) incluídas no `pnpm test`.
2. `pnpm audit --prod` sem alto/crítico. Lockfile só com os pacotes do T1.
3. `grep -rn dangerouslySetInnerHTML src` vazio. `grep -rE 'BETTER_AUTH_SECRET|GOOGLE_CLIENT_SECRET|DATABASE_URL' dist/` vazio.
4. `pnpm dev` sem env: site igual a hoje, sem botão de entrar, `/api/config` 404, tutor ok, tela `#privacidade` abre pelo rodapé, console limpo.
5. `pnpm build && pnpm preview`: mesmo comportamento do passo 4 (FR-13).
6. Pendente para o `/deploy-work` (fora desta rodada): PRD §18, passos 3–8, com Google, Neon e Vercel reais.

## Implementation

**Branch**: `feature/login-e-progresso-na-conta` · **Base**: `feature/aulas-praticas-e-tutor` (PR #1 aberto) · **Date**: 2026-12-01

| Task | Commit | Check | Lint / Types / Tests |
|---|---|---|---|
| T1 | `5f235fb` | ✅ audit limpo; spike de runtime (migrações, `testUtils.login`, cascata, sign-out revoga) | — (sem script de lint) / ✅ / ✅ 388 |
| T2 | `fdf5499` | ✅ | — / ✅ / ✅ 389 |
| T3 | `1dd8dcb` | ✅ | — / ✅ / ✅ 397 |
| T4 | `2170954` | ✅ 9 testes (PGlite) | — / ✅ / ✅ 406 |
| T5 | `d260e31` | ✅ 6 testes | — / ✅ / ✅ 412 |
| T6 | `788929f` | ✅ 15 testes (matriz de autorização) | — / ✅ / ✅ 427 |
| T7 | `83ecabb` | ✅ build; dev sem env: tutor ok, `/api/config` sem login | — / ✅ / ✅ 433 |
| T8 | `752ed23` | ✅ 23 testes do cliente | — / ✅ / ✅ 448 |
| T9 | `30b3fe9` | ✅ navegador (deslogado e com env fictício); bundle +3,6 kB gzip | — / ✅ / ✅ 450 |
| T10 | `b9f2f50` | ✅ comandos citados existem | — / ✅ / ✅ 450 |

### Deviations
- **T3**: a validação estrita ficou em `server/account/request.ts`, lançando `Refusal`, no molde de `server/tutor/request.ts`, e não em `src/account/protocol.ts` devolvendo um resultado. Entrou `sanitizeProgress` no cliente: dados antigos do navegador não travam a sincronização. `mergeProgress` saiu do T3 e entrou no T8, quando passou a ter uso (unir o que mudou enquanto o POST ia e voltava).
- **T4**: `getMigrations` fica em `better-auth/db/migration`, não em `better-auth/db`. Apagar a conta é um único `DELETE` (atômico; a cascata é das FKs), não uma transação explícita. O `Pool` do Neon precisou de um adaptador tipado para o `PostgresPool` do Kysely (sobrecargas de `connect`). As opções de migração usam só o banco (`migrationOptions`), porque nenhum plugin adiciona tabela.
- **T5**: `mapProfileToUser` devolve `image: undefined`, já que o tipo da lib não aceita `null` e o `undefined` sobrescreve a foto no espalhamento (testado pela `getUserInfo` do provedor). Acrescentado `advanced.disableOriginCheck: false`: o Better Auth desliga a checagem de origem em ambiente de teste (`create-context.mjs:212`) e, sem isso, os testes não veriam o comportamento de produção. Por design da lib, a origem só é conferida com cookie presente; o `callbackURL` é sempre validado (os dois casos estão testados).
- **T7**: sem env, `/api/config` no dev/preview cai no fallback de SPA do Vite (200 HTML), não em 404. O cliente só liga o login com JSON `{ login: true }`, então o efeito é o mesmo (FR-13). Na Vercel sem env, `api/index.ts` responde 404 (testado em `buildAccountApp`). `accountMiddleware` foi exportado para ser testável sem cast.
- **T8**: o sincronizador separa `kick` (envia; com envio em andamento, reenvia depois) de `flush` (espera o atual ou envia o pendente), com uma marca `dirty` para não mandar sem mudança.
- **T9**: o estado deslogado carrega uma mensagem (erro do Google, sessão expirada, "Conta apagada."), conforme o fluxo do PRD §6. `VITE_PRIVACY_CONTACT` entrou no `.env.example`.

### Definition of Done
- [x] Musts verificáveis sem Google/Neon reais atendem ao critério: FR-2 a FR-14 e FR-16, por testes de integração (PGlite + sessões reais do Better Auth) e de cliente. FR-1 (fluxo Google), na parte local: URL do Google com state/PKCE, callback só para o site.
- [x] Matriz de autorização: cada rota com teste do dono, sem sessão, cookie forjado, outra origem, sem origem, outro usuário e corpo inválido (`server/account/routes.test.ts`)
- [x] OWASP e LGPD: testes das colunas "How it's tested" passando (A01, A02 headers, A03 audit, A04 secret/TLS, A05, A06, A07 sign-out revoga + PKCE, A08, A09 logs sem PII, A10 503 genérico; LGPD art. 6 III sem foto, art. 16/18 VI cascata)
- [x] `pnpm typecheck && pnpm test && pnpm build` verdes (450 testes, 32 arquivos)
- [ ] Deploy de preview com login real pelo Google e sincronização entre dois navegadores — fora desta rodada (a pessoa pediu sem deploy). Fica para o `/deploy-work`
- [x] Aviso de privacidade escrito e linkado (cabeçalho e rodapé). Publicado só no deploy
- [ ] Deploy de produção — fora desta rodada
- [ ] FR-15 (site publicado) — fora desta rodada; preparo feito (`api/index.ts`, `vercel.json`, README)
- [ ] Estado logado no navegador (nome, Sair, Apagar conta, diálogo): não verificado visualmente sem sessão real. A lógica é coberta por testes de rota e de cliente

### Verification
1. `pnpm typecheck` ✅ · `pnpm test` ✅ 450 · `pnpm build` ✅
2. `pnpm audit --prod` → "No known vulnerabilities found". Lockfile só com os pacotes do T1
3. `grep dangerouslySetInnerHTML src` → 0. `dist/` sem valores de segredo (o nome `BETTER_AUTH_SECRET` aparece só como getter de env dentro do client do Better Auth, sem valor)
4. `pnpm dev` sem env: sem botão de entrar, tutor ok (`/__mllab/tutor/status` respondendo), `#privacidade` pelo rodapé, console limpo. Com env fictício: "Entrar com Google" e "Privacidade" no cabeçalho
5. `pnpm build && pnpm preview` sem env: `/api/config` → HTML (sem login)
6. Pendente para o `/deploy-work`: PRD §18, passos 3–8, com Google, Neon e Vercel reais. Validar também o rewrite `/api/:path*` → `/api` preservando o path

### Inherited failures
none
