import { useState } from 'react';
import { APARTMENTS, fmt } from '../data/apartments';
import { Bars } from '../figures/Bars';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge1, python1 } from './py/l1';
import type { LessonDef } from './types';

const COLS = APARTMENTS.length;
const FEATURES = [
  { key: 'area', label: 'área', unit: 'm²' },
  { key: 'rooms', label: 'quartos', unit: '' },
  { key: 'metro', label: 'metrô', unit: 'm' },
  { key: 'price', label: 'preço', unit: 'R$ mil' },
] as const;
const ROWS = FEATURES.length;
const LABEL_ROW = ROWS - 1;

/** Cada célula da grade é um valor da tabela: linha = coluna da tabela, coluna = um apartamento. */
const HEIGHTS = FEATURES.flatMap((f) => {
  const vals = APARTMENTS.map((a) => a[f.key]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  return vals.map((v) => 3 + (24 * (v - lo)) / (hi - lo));
});
const cellsOfExample = (e: number) => FEATURES.map((_, r) => r * COLS + e);
const labelCells = APARTMENTS.map((_, e) => LABEL_ROW * COLS + e);
const describe = (i: number) => {
  const r = Math.floor(i / COLS);
  const e = i % COLS;
  const f = FEATURES[r];
  const a = APARTMENTS[e];
  return f && a ? `apê ${e + 1} · ${f.label} ${a[f.key]} ${f.unit}` : '';
};

/** Ordem fixa de sorteio para separar o teste. */
const SHUFFLE = [7, 2, 9, 4, 0, 5, 1, 8, 3, 6];

const KINDS = ['Regressão', 'Classificação', 'Agrupamento'] as const;
type Kind = (typeof KINDS)[number];
const CASES: { q: string; kind: Kind }[] = [
  { q: 'Prever o preço de um apartamento', kind: 'Regressão' },
  { q: 'Dizer se um e-mail é spam ou não', kind: 'Classificação' },
  { q: 'Separar clientes em grupos parecidos, sem rótulo', kind: 'Agrupamento' },
  { q: 'Estimar quantos minutos um pedido leva para chegar', kind: 'Regressão' },
  { q: 'Reconhecer se a foto é de um gato, cachorro ou pássaro', kind: 'Classificação' },
];

function Body({ step }: { step: number }) {
  const [mode, setMode] = useState<'classic' | 'ml'>('classic');
  const [hover, setHover] = useState(-1);
  const [testCount, setTestCount] = useState(2);
  const [picks, setPicks] = useState<Record<number, Kind>>({});

  const test = SHUFFLE.slice(0, testCount);

  if (step === 0) {
    return (
      <StepLayout
        text={
          <>
            <p>
              Na programação de sempre, <strong>você escreve a regra</strong>: “se a área for maior
              que 80 m², o preço é alto”. O computador só executa.
            </p>
            <p>
              Em machine learning a ordem se inverte: você entrega <strong>exemplos</strong> de
              entradas com as respostas certas, e um algoritmo <strong>descobre a regra</strong>{' '}
              sozinho. A regra aprendida é o <em>modelo</em>.
            </p>
            <Callout title="Por que isso importa">
              <p>
                Muitas regras são difíceis demais de escrever à mão (reconhecer um rosto, prever um
                preço com dezenas de fatores), mas fáceis de mostrar por exemplos.
              </p>
            </Callout>
            <p className="muted">Alterne os dois modos no laboratório e compare o que entra e o que sai.</p>
          </>
        }
        figure={
          <Bars
            label="Grade com os dez apartamentos da aula"
            caption="Os dados: cada coluna de blocos é um apartamento."
            rows={ROWS}
            cols={COLS}
            maxH={27}
            scale={2.2}
            heights={HEIGHTS}
            hi={mode === 'ml' ? labelCells : []}
            describe={describe}
          />
        }
        lab={
          <div className="lab">
            <div className="segmented" role="tablist" aria-label="Modo">
              <button type="button" role="tab" aria-selected={mode === 'classic'} onClick={() => setMode('classic')}>
                Programação tradicional
              </button>
              <button type="button" role="tab" aria-selected={mode === 'ml'} onClick={() => setMode('ml')}>
                Machine learning
              </button>
            </div>
            <FlowDiagram mode={mode} />
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const hi = hover >= 0 ? cellsOfExample(hover) : labelCells;
    return (
      <StepLayout
        text={
          <>
            <p>
              Um conjunto de dados é uma tabela. Cada <strong>linha é um exemplo</strong> (aqui, um
              apartamento). As colunas que descrevem o exemplo são as <strong>features</strong>; a
              coluna que queremos prever é o <strong>rótulo</strong> (o preço).
            </p>
            <Formula>exemplo = (features, rótulo) = ((área, quartos, metrô), preço)</Formula>
            <p>
              Na figura, as três fileiras de trás são as features e a da frente, mais clara, é o
              rótulo. Passe o mouse numa linha da tabela, ou num bloco, para ver o mesmo apartamento
              nos dois lugares.
            </p>
            <Callout title="Vocabulário">
              <p>
                Também se diz <em>atributo</em> ou <em>variável de entrada</em> para feature, e{' '}
                <em>alvo</em> ou <em>target</em> para rótulo.
              </p>
            </Callout>
          </>
        }
        figure={
          <Bars
            label="Grade de features e rótulo"
            caption={hover >= 0 ? `Apartamento ${hover + 1}` : 'Fileira da frente: o rótulo (preço).'}
            rows={ROWS}
            cols={COLS}
            maxH={27}
            scale={2.2}
            heights={HEIGHTS}
            hi={hi}
            describe={describe}
            onHover={(i) => setHover(i < 0 ? -1 : i % COLS)}
          />
        }
        lab={
          <div className="lab">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  {FEATURES.map((f) => (
                    <th key={f.key} className={f.key === 'price' ? 'label-col' : undefined}>
                      {f.label}
                      {f.unit ? <span className="unit"> {f.unit}</span> : null}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {APARTMENTS.map((a, i) => (
                  <tr
                    key={i}
                    className={hover === i ? 'active' : undefined}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover(-1)}
                  >
                    <td className="num">{i + 1}</td>
                    <td className="num">{a.area}</td>
                    <td className="num">{a.rooms}</td>
                    <td className="num">{a.metro}</td>
                    <td className="num label-col">{a.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="lab-note">3 features · 1 rótulo · 10 exemplos</p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const testCells = test.flatMap(cellsOfExample);
    const pct = (testCount / COLS) * 100;
    return (
      <StepLayout
        text={
          <>
            <p>
              Um modelo que só acerta os exemplos que já viu não serve: ele pode ter{' '}
              <strong>decorado</strong> as respostas. Por isso separamos parte dos dados antes de
              treinar.
            </p>
            <ul>
              <li>
                <strong>Treino</strong>: os exemplos que o algoritmo usa para ajustar o modelo.
              </li>
              <li>
                <strong>Teste</strong>: exemplos escondidos até o fim, para medir como o modelo se sai
                em dados novos.
              </li>
            </ul>
            <p>
              Um modelo que vai bem no treino e mal no teste sofre de <strong>overfitting</strong>.
              O comum é guardar de 20% a 30% para teste.
            </p>
          </>
        }
        figure={
          <Bars
            label="Separação entre treino e teste"
            caption="Apagados: os apartamentos guardados para teste."
            rows={ROWS}
            cols={COLS}
            maxH={27}
            scale={2.2}
            heights={HEIGHTS}
            lo={testCells}
            describe={(i) => `${describe(i)} · ${test.includes(i % COLS) ? 'teste' : 'treino'}`}
          />
        }
        lab={
          <div className="lab">
            <label className="slider">
              <span className="slider-label">Teste</span>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={testCount}
                onChange={(e) => setTestCount(Number(e.target.value))}
              />
              <span className="num slider-value">{fmt(pct, 0)}%</span>
            </label>
            <div className="split-bar" aria-hidden="true">
              <span style={{ flexGrow: COLS - testCount }}>treino · {COLS - testCount}</span>
              <span className="test" style={{ flexGrow: testCount }}>
                teste · {testCount}
              </span>
            </div>
            <ul className="chip-list">
              {APARTMENTS.map((_, i) => (
                <li key={i} className={test.includes(i) ? 'chip off' : 'chip'}>
                  apê {i + 1}
                </li>
              ))}
            </ul>
            <p className="lab-note">
              {testCount >= 4
                ? 'Sobra pouco para treinar: o modelo aprende com menos exemplos.'
                : testCount === 1
                  ? 'Um só exemplo de teste é uma medida frágil.'
                  : 'Um equilíbrio razoável para um conjunto tão pequeno.'}
            </p>
          </div>
        }
      />
    );
  }

  const answered = Object.keys(picks).length;
  const right = CASES.filter((c, i) => picks[i] === c.kind).length;
  return (
    <StepLayout
      text={
        <>
          <p>Os problemas de ML se dividem pelo tipo de resposta que você quer:</p>
          <ul>
            <li>
              <strong>Regressão</strong>: a resposta é um número (preço, tempo, temperatura).
            </li>
            <li>
              <strong>Classificação</strong>: a resposta é uma categoria (spam ou não, gato ou
              cachorro).
            </li>
            <li>
              <strong>Agrupamento</strong>: não há rótulo; o algoritmo junta exemplos parecidos.
            </li>
          </ul>
          <p>
            Regressão e classificação são <strong>aprendizado supervisionado</strong> (há rótulo).
            Agrupamento é <strong>não supervisionado</strong>. Nosso exemplo dos apartamentos é uma
            regressão, e é o tema da próxima aula.
          </p>
        </>
      }
      figure={
        <Bars
          label="O rótulo dos apartamentos é um número"
          caption="O rótulo é um número contínuo: regressão."
          rows={ROWS}
          cols={COLS}
          maxH={27}
          scale={2.2}
          heights={HEIGHTS}
          hi={labelCells}
          mark={LABEL_ROW * COLS + COLS - 1}
          describe={describe}
        />
      }
      lab={
        <div className="lab">
          <ol className="sort-list">
            {CASES.map((c, i) => {
              const pick = picks[i];
              return (
                <li key={i}>
                  <span>{c.q}</span>
                  <div className="segmented small">
                    {KINDS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={pick === k}
                        className={pick === k ? (k === c.kind ? 'is-right' : 'is-wrong') : undefined}
                        onClick={() => setPicks({ ...picks, [i]: k })}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="lab-note num">
            {answered === 0 ? 'Classifique cada problema.' : `${right} de ${CASES.length} certos`}
          </p>
        </div>
      }
    />
  );
}

function FlowDiagram({ mode }: { mode: 'classic' | 'ml' }) {
  const inputs = mode === 'classic' ? ['Dados', 'Regras'] : ['Dados', 'Respostas'];
  const output = mode === 'classic' ? 'Respostas' : 'Regras (modelo)';
  return (
    <svg className="flow" viewBox="0 0 360 170" role="img" aria-label={`${inputs.join(' + ')} entram, ${output} sai`}>
      {inputs.map((t, i) => (
        <g key={t}>
          <rect className={t === 'Respostas' ? 'box hi' : 'box'} x={8} y={18 + i * 80} width={104} height={50} rx={6} />
          <text x={60} y={48 + i * 80} textAnchor="middle">
            {t}
          </text>
          <path className="wire" d={`M112 ${43 + i * 80} C 140 ${43 + i * 80}, 130 85, 150 85`} />
        </g>
      ))}
      <rect className="box" x={150} y={58} width={84} height={54} rx={6} />
      <text x={192} y={82} textAnchor="middle">
        {mode === 'classic' ? 'Programa' : 'Algoritmo'}
      </text>
      <text className="sub" x={192} y={98} textAnchor="middle">
        {mode === 'classic' ? 'executa' : 'aprende'}
      </text>
      <path className="wire" d="M234 85 H 252" />
      <path className="arrow" d="M246 80 L 253 85 L 246 90" />
      <rect className={mode === 'ml' ? 'box hi' : 'box'} x={254} y={58} width={100} height={54} rx={6} />
      <text x={304} y={89} textAnchor="middle">
        {output}
      </text>
    </svg>
  );
}

export const lesson1: LessonDef = {
  id: 'o-que-e-ml',
  title: 'O que é machine learning',
  summary: 'Aprender regras a partir de exemplos: dados, features, rótulo, treino e teste.',
  minutes: 8,
  steps: ['Regras vs. exemplos', 'Features e rótulo', 'Treino e teste', 'Tipos de problema'],
  quiz: [
    {
      q: 'Em machine learning, o que você entrega ao algoritmo para ele aprender?',
      options: [
        'As regras prontas',
        'Só as respostas',
        'Exemplos com as respostas certas',
        'O código do modelo',
      ],
      answer: 2,
      why: 'O algoritmo recebe exemplos (entradas + respostas) e descobre a regra: o modelo.',
    },
    {
      q: 'Na tabela de apartamentos, o preço é…',
      options: [
        'O rótulo',
        'Uma feature',
        'Um exemplo',
        'O modelo',
      ],
      answer: 0,
      why: 'O preço é o que queremos prever: o rótulo. Área, quartos e metrô são features.',
    },
    {
      q: 'Para que serve o conjunto de teste?',
      options: [
        'Treinar mais rápido',
        'Corrigir os rótulos errados',
        'Escolher as features',
        'Medir o modelo em dados que ele não viu',
      ],
      answer: 3,
      why: 'Ele fica escondido no treino para revelar se o modelo generaliza ou só decorou.',
    },
  ],
  python: python1,
  challenge: challenge1,
  Body,
};
