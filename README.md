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

## O que tem no MVP

Módulo **01. Fundamentos**, três aulas de 4 passos + uma checagem cada:

1. **O que é machine learning**: regras vs. exemplos, features e rótulo, treino e teste, tipos de problema.
2. **Regressão linear**: a reta ŷ = w·x + b, erro quadrático médio, mínimos quadrados, previsão.
3. **Gradiente descendente**: a curva do erro, o gradiente, o passo de atualização, taxa de aprendizado.

Cada passo tem uma aba **Python** com o mesmo conceito em NumPy, pandas e scikit-learn, e cada
checagem tem um **desafio em Python** com teste automático. O código é editável e roda no próprio
navegador (veja abaixo).

Mais a página **Conceitos** (glossário com busca, cada termo leva ao passo onde aparece). O
progresso fica no `localStorage` do navegador.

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

## Estrutura

```
src/
  data/apartments.ts        dataset dos 10 apartamentos + EQM, mínimos quadrados, gradiente
  figures/                  figura isométrica (kernel hairline vendorizado) e o wrapper React
  labs/Plot.tsx             gráfico 2D, slider e readout no traço hairline
  lessons/
    course.ts               trilha: módulos e aulas
    types.ts                LessonDef / QuizQuestion
    StepLayout.tsx          layout de um passo (texto + figura | laboratório)
    l1-…, l2-…, l3-…        as aulas
    py/                     o código Python de cada passo e os desafios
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
   aluno e passa se nenhum `assert` falhar).
2. Registre a aula no módulo certo em `src/lessons/course.ts` (tirando o título de `soon`).
3. Se a aula trouxer termos novos, adicione-os em `src/Concepts.tsx`.
