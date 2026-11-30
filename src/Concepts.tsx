import { useState } from 'react';
import { lessonById } from './lessons/course';
import { hrefOf } from './routes';

interface Concept {
  term: string;
  def: string;
  formula?: string;
  lesson: string;
  step: number;
}

const CONCEPTS: Concept[] = [
  { term: 'Modelo', def: 'A regra aprendida a partir dos dados: recebe uma entrada e devolve uma previsão.', lesson: 'o-que-e-ml', step: 0 },
  { term: 'Exemplo', def: 'Uma linha do conjunto de dados: um caso com suas features e, se houver, o rótulo.', lesson: 'o-que-e-ml', step: 1 },
  { term: 'Feature', def: 'Uma característica de entrada usada para prever (área, quartos, distância do metrô).', lesson: 'o-que-e-ml', step: 1 },
  { term: 'Rótulo', def: 'A resposta certa que o modelo deve aprender a prever. Também chamado de alvo ou target.', lesson: 'o-que-e-ml', step: 1 },
  { term: 'Treino e teste', def: 'Treino ajusta o modelo; teste fica escondido para medir o desempenho em dados novos.', lesson: 'o-que-e-ml', step: 2 },
  { term: 'Overfitting', def: 'O modelo decora o treino e vai mal em dados que não viu.', lesson: 'o-que-e-ml', step: 2 },
  { term: 'Regressão', def: 'Problema em que a resposta é um número contínuo.', lesson: 'o-que-e-ml', step: 3 },
  { term: 'Classificação', def: 'Problema em que a resposta é uma categoria.', lesson: 'o-que-e-ml', step: 3 },
  { term: 'Aprendizado supervisionado', def: 'Aprender a partir de exemplos com rótulo. Sem rótulo, é não supervisionado.', lesson: 'o-que-e-ml', step: 3 },
  { term: 'Regressão linear', def: 'Modelo que prevê com uma reta (ou um plano, com várias features).', formula: 'ŷ = w·x + b', lesson: 'regressao-linear', step: 0 },
  { term: 'Peso e viés', def: 'Os parâmetros da reta: o peso w dá a inclinação, o viés b desloca a reta.', lesson: 'regressao-linear', step: 0 },
  { term: 'Erro quadrático médio', def: 'A média dos erros ao quadrado. É a função de custo da regressão linear.', formula: 'EQM = média (ŷ − y)²', lesson: 'regressao-linear', step: 1 },
  { term: 'Função de custo', def: 'Um número que diz o quanto o modelo erra. Treinar é minimizá-lo.', lesson: 'regressao-linear', step: 1 },
  { term: 'Mínimos quadrados', def: 'Fórmula fechada que dá a reta de menor EQM.', lesson: 'regressao-linear', step: 2 },
  { term: 'Underfitting', def: 'O modelo é simples demais para o padrão dos dados e erra de forma sistemática.', lesson: 'regressao-linear', step: 3 },
  { term: 'Gradiente', def: 'A inclinação do custo em relação a um parâmetro: aponta para onde o erro sobe.', lesson: 'gradiente-descendente', step: 1 },
  { term: 'Gradiente descendente', def: 'Repetir passos contra o gradiente até chegar ao fundo do custo.', formula: 'w ← w − η · gradiente', lesson: 'gradiente-descendente', step: 2 },
  { term: 'Taxa de aprendizado', def: 'O tamanho de cada passo (η). Pequena demais é lenta; grande demais diverge.', lesson: 'gradiente-descendente', step: 3 },
  { term: 'Hiperparâmetro', def: 'Um valor escolhido por você antes do treino, como η. Não é aprendido.', lesson: 'gradiente-descendente', step: 3 },
  { term: 'Normalização', def: 'Colocar as features numa escala parecida para o treino ficar estável.', lesson: 'gradiente-descendente', step: 0 },
];

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Concepts() {
  const [q, setQ] = useState('');
  const list = CONCEPTS.filter((c) => norm(c.term + ' ' + c.def).includes(norm(q)));
  return (
    <section className="page concepts" aria-labelledby="concepts-title">
      <h2 id="concepts-title">Conceitos</h2>
      <p className="muted">Os termos das aulas em uma linha cada. Clique para ir ao passo onde aparecem.</p>
      <input
        className="search"
        type="search"
        placeholder="Buscar um conceito"
        aria-label="Buscar um conceito"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="concept-grid">
        {list.map((c) => {
          const l = lessonById(c.lesson);
          return (
            <li key={c.term}>
              <a className="concept-card" href={hrefOf({ screen: 'lesson', lessonId: c.lesson, step: c.step })}>
                <span className="concept-term">{c.term}</span>
                <span className="concept-def">{c.def}</span>
                {c.formula ? <span className="formula num">{c.formula}</span> : null}
                <span className="concept-from">{l?.title}</span>
              </a>
            </li>
          );
        })}
        {list.length === 0 ? <li className="muted">Nada encontrado.</li> : null}
      </ul>
    </section>
  );
}
