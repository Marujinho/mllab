# MLLab

Aulas curtas de machine learning, com o conceito explicado em poucas linhas e um laboratório ao
lado para ajustar os números e ver o modelo reagir. Mesma identidade visual do ArchSim
(paleta e traço hairline, cor só para estado).

## Rodar

Requer Node 22.13+ ou 24 e pnpm 9.

```bash
pnpm install
pnpm dev          # http://127.0.0.1:5174
```

`pnpm build && pnpm preview` serve o build em `http://127.0.0.1:4174`.

## Aulas

Dezenove aulas de 4 passos + uma checagem cada, sempre com exemplo da vida real:

**01. Fundamentos**
1. **O que é machine learning**: regras vs. exemplos, features e rótulo, treino e teste, tipos de problema.
2. **Regressão linear**: a reta ŷ = w·x + b, erro quadrático médio, mínimos quadrados, previsão.
3. **Gradiente descendente**: a curva do erro, o gradiente, o passo de atualização, taxa de aprendizado.

**02. Dados do mundo real**
4. **Montando uma base de dados**: perfis e swipes de um app de namoro tipo Tinder viram uma tabela
   de pares com o rótulo `deu_match`; features (distância, idade, interesses) e armadilhas
   (vazamento, desbalanceamento, viés de amostra).
5. **Limpando e preparando os dados**: pedidos de delivery com texto sujo, faltantes, outlier;
   mediana, one-hot de bairro e padronização, medindo o erro em minutos a cada etapa.

**03. Classificação**
6. **Regressão logística**: "vai dar match?" com a sigmoide, log-loss e o limiar de decisão.
7. **Árvores de decisão**: um banco digital aprovando cartão; Gini, profundidade e overfitting,
   explicar a decisão e cuidado com proxies.
8. **Métricas de classificação**: fraude no cartão; a acurácia que engana, matriz de confusão,
   precisão, recall e o limiar que custa menos em R$.

**04. Mercado financeiro**
9. **Prevendo o movimento do mercado**: pregões de uma ação; retornos, features só do passado,
   split temporal vs. embaralhado, baseline e o vazamento que dá 100%.

**05. Redes neurais**
10. **O neurônio**: um filtro de spam de e-mail com pesos que você mexe; ativações (degrau,
    sigmoide, ReLU); o neurônio é a regressão logística; o caso do anexo que um neurônio só não resolve.
11. **Backpropagation**: uma rede 2→2→1 que prevê o preço de uma corrida por app; passada para
    frente com todos os números, regra da cadeia, o gradiente de cada peso e um passo de treino.
12. **Treinando uma rede**: cancelamento de assinatura de streaming treinado no navegador
    (épocas, mini-lotes, neurônios, taxa), treino vs. validação e parada antecipada; dígitos
    escritos à mão com `MLPClassifier`.

**06. Modelos que mais se usam**
13. **Random Forest**: quem vai cancelar o plano da academia; bootstrap, sorteio de features,
    votação de 60 árvores contra uma só e importância das features.
14. **Gradient Boosting**: preço de aluguel; começar pela média, árvores rasas nos resíduos, taxa
    de aprendizado e rodadas demais; `HistGradientBoostingRegressor` (a ideia do XGBoost/LightGBM).
15. **KNN**: perfis parecidos no app de namoro; distância, os k vizinhos votam, quanto vale k e por
    que sem escala o km manda em tudo.
16. **SVM**: avaliações no app de entrega; a reta de maior margem, vetores de suporte, o C e o
    kernel RBF para fronteira curva.
17. **Naive Bayes**: golpe no WhatsApp; contar palavras, regra de Bayes, a suposição "ingênua",
    Laplace e logs; `CountVectorizer` + `MultinomialNB`.

**07. Encontrando padrões** (sem rótulo)
18. **K-means**: segmentar clientes de uma loja online; atribuir e mover centros, inércia, método
    do cotovelo e uma campanha por grupo.
19. **PCA**: músicas de um app de streaming com 8 características resumidas em 2; variância
    explicada, escala antes e K-means sobre a projeção.

Cada passo tem uma aba **Python** com o mesmo conceito em NumPy, pandas e scikit-learn, e cada
checagem tem um **desafio em Python** com teste automático. O código é editável e roda no próprio
navegador (veja abaixo).

Mais a página **Conceitos** (glossário com busca, cada termo leva ao passo onde aparece). O
progresso fica no `localStorage` do navegador.

## Tutor: tire dúvidas com o Claude durante a aula

Em qualquer aula, **Tirar dúvida** abre um painel de chat com o Claude. Ele recebe junto com a
pergunta o que você está vendo: a aula, o passo, o texto do passo, o seu código Python como está
no editor e a última saída ou erro. A conversa fica só na memória da página.

O tutor roda pelo servidor local do `pnpm dev` (ou `pnpm preview`), com um destes logins:

- **Assinatura do Claude** (recomendado): tenha o [Claude Code](https://claude.com/claude-code)
  instalado e logado (`claude` no terminal, uma vez). O MLLab chama o `claude` em modo print, sem
  ferramentas, sem MCP e sem salvar sessão.
- **API key**: `ANTHROPIC_API_KEY=sk-ant-… pnpm dev`. A chave fica só no servidor local; o
  navegador nunca a vê.

Com os dois disponíveis, o painel deixa escolher. Modelo padrão: `claude-opus-5-5` (troque com
`MLLAB_TUTOR_MODEL`). `MLLAB_TUTOR_FAKE=1 pnpm dev` usa um tutor de mentira, sem rede.

Na versão estática (sem servidor), o painel oferece **Copiar pergunta com contexto** para colar em
qualquer chat. As rotas `/__mllab/tutor/*` só aceitam a própria página do app pelo loopback
(Host e Origin conferidos), para outra aba do navegador não usar seu login.

## Conta e progresso na nuvem

Sem configuração, o progresso fica só no navegador (como sempre) e o botão de entrar não aparece.
Com as variáveis abaixo, aparece **Entrar com Google**, e o progresso (passos vistos, aulas
concluídas, desafios) passa a ser salvo na conta e unido ao do navegador. Publicado na Vercel, a
API roda em `api/index.ts`. No `pnpm dev`/`preview`, o mesmo handler é servido pelo Vite.

1. **Banco**: crie um Postgres pelo Marketplace da Vercel (Neon). A integração cria `DATABASE_URL`
   (precisa de `sslmode=require`).
2. **Google**: no Google Cloud, crie um OAuth client do tipo "Web application" com o redirect
   `<BETTER_AUTH_URL>/api/auth/callback/google`, um para produção e outro para
   `http://127.0.0.1:5174` se quiser login no dev.
3. **Variáveis**: copie `.env.example` para `.env.local` (dev) e cadastre na Vercel. **Production**
   e **Preview** têm valores próprios: no Preview, use um banco separado (a integração do Neon
   cria um branch por preview) e `BETTER_AUTH_URL` com a URL fixa do preview (alias da branch),
   cadastrada também como redirect no Google. Nunca aponte um preview para o banco de produção.
   Variáveis: `DATABASE_URL`, `BETTER_AUTH_SECRET` (`openssl rand -base64 32`),
   `BETTER_AUTH_URL` (a origem do site), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e, opcional,
   `VITE_PRIVACY_CONTACT` (o contato que aparece no aviso de privacidade).
4. **Tabelas**: `pnpm db:migrate` (lê `.env.local`). Rode antes do primeiro deploy e depois de
   atualizar o `better-auth`.

O tutor continua só local: publicado, o painel mostra o aviso de servidor local. A origem aceita é
só a de `BETTER_AUTH_URL`: para login no `pnpm preview` (porta 4174), use
`BETTER_AUTH_URL=http://127.0.0.1:4174`, e abra sempre por `127.0.0.1` (não `localhost`).

**Privacidade (LGPD).** O aviso fica em `#privacidade`. A conta guarda nome, e-mail, id Google,
sessões (sem IP nem navegador) e progresso, sem foto e sem os tokens do Google. **Apagar conta** remove tudo na hora. Num incidente de segurança
com dados pessoais:
1. Avalie o que vazou e de quem (tabelas `user`, `session`, `account`, `lesson_progress`).
2. Troque `BETTER_AUTH_SECRET`, o que derruba todas as sessões.
3. Avise a ANPD e as pessoas afetadas em prazo razoável (art. 48), registrando o que aconteceu e o
   que foi feito.

## Python no navegador

O Python roda com [Pyodide](https://pyodide.org) (CPython compilado para WebAssembly) dentro de um
Web Worker, então a página não trava. O núcleo vem da CDN do jsDelivr na primeira vez que alguém
clica em **Rodar** (alguns segundos); NumPy, pandas, scikit-learn e matplotlib são baixados quando
o código os importa, e o navegador guarda tudo em cache. Gráficos do matplotlib aparecem como
imagem abaixo da saída, já no tema da página.

- `⌘/Ctrl + Enter` roda; **Parar** derruba o worker (útil para laço infinito); **Restaurar** volta
  ao código original do passo.
- Para usar outra cópia do Pyodide (offline, por exemplo), defina `VITE_PYODIDE_URL` apontando
  para uma pasta com `pyodide.mjs` e os pacotes.

## Testes

```bash
pnpm typecheck
pnpm test                 # Vitest: dados e matemática dos labs, trilha, glossário, tutor, conta (Postgres em memória)
pnpm check:python         # roda o Python de todas as aulas e as soluções dos desafios
```

`check:python` usa `python3` (ou `MLLAB_PYTHON=/caminho/do/python`) com numpy, pandas,
scikit-learn e matplotlib instalados.

## Estrutura

```
server/                     servidor local do tutor (plugin Vite): guard, rotas SSE, provedores
  account/                  API da conta: Better Auth, rotas de progresso, plugin do Vite
  db/                       schema, migração e conexão com o Postgres (Neon)
api/index.ts                a Vercel Function de /api/* (vercel.json reescreve para ela)
src/
  data/                     datasets e matemática dos labs (apartamentos, namoro, delivery,
                            crédito, fraude, mercado, redes neurais, floresta, boosting, KNN, SVM,
                            Naive Bayes, K-means, PCA) + rng.ts, o sorteio igual ao do Python
  tutor/                    painel "Tirar dúvida", contexto do passo, cliente SSE
  account/                  login, sincronização do progresso, menu da conta
  figures/                  figura isométrica (kernel hairline vendorizado) e o wrapper React
  labs/Plot.tsx             gráfico 2D, slider e readout no traço hairline
  labs/Groups.tsx           marcadores de grupo (forma + cor) das aulas K-means e PCA
  lessons/
    course.ts               trilha: módulos e aulas
    types.ts                LessonDef / QuizQuestion
    StepLayout.tsx          layout de um passo (texto + figura | laboratório)
    l1-… a l19-…            as aulas
    py/                     o código Python de cada passo e os desafios (index.ts registra tudo)
  LessonView.tsx            sidebar do curso, stepper "Nesta aula", navegação
  py/                       worker do Pyodide, runtime e editor de código
  Quiz.tsx, Concepts.tsx
  theme/                    tokens.css e tema claro/escuro (do ArchSim)
  vendor/kernel.js          hairline kernel, MIT (ver LICENSE-hairline)
```

## Adicionar uma aula

1. Crie `src/lessons/lN-nome.tsx` exportando um `LessonDef`: `steps` (títulos), `quiz` e um
   `Body({ step })` que devolve um `<StepLayout text figure lab />` por passo. O estado do
   laboratório vive no `Body` e é mantido entre os passos da mesma aula. Coloque o Python de cada
   passo em `python` e o desafio em `challenge` (`starter` + `test`, que roda depois do código do
   aluno e passa se nenhum `assert` falhar, + `solution`, que o `check:python` testa).
   Registre o Python em `src/lessons/py/index.ts`.
2. Registre a aula no módulo certo em `src/lessons/course.ts` (tirando o título de `soon`).
3. Se a aula trouxer termos novos, adicione-os em `src/Concepts.tsx`.
