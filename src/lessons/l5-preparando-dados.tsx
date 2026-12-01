import { useState } from 'react';
import {
  ORDERS,
  OUTLIER_MIN,
  RAW,
  TRAIN_SIZE,
  districtNames,
  evaluate,
  evaluateGd,
  fmt,
  prepare,
  problemsOf,
  spreads,
  cleanText,
  type DistrictCoding,
  type Missing,
  type PrepOptions,
  type Problem,
} from '../data/delivery';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge5, python5 } from './py/l5';
import type { LessonDef } from './types';

const N = ORDERS.length;
/** A figura do one-hot mostra só os 12 primeiros pedidos, para os blocos não ficarem minúsculos. */
const HOT = 12;

/** Escala da figura isométrica para a grade caber no quadro (cerca de 280 de largura). */
const fitScale = (rows: number, cols: number) => Math.min(3.2, 280 / ((cols * 16 + rows * 16 + 16) * Math.SQRT1_2));
const COLS = 6;
const ROWS = N / COLS;
const PROBLEMS = ORDERS.map(problemsOf);
const PROBLEM_ROWS = PROBLEMS.flatMap((p, i) => (p.length ? [i] : []));
const RAW_MAE = evaluate(RAW).mae;
const STEPS = 100;
const SPREADS = spreads();
const NUMERIC = ['distância', 'hora', 'chovendo', 'itens', 'preparo'];

const XD: [number, number] = [20, 70];
const YD: [number, number] = [0, 120];
const S = makeScale(XD, YD);
const clampY = (v: number) => Math.min(YD[1], Math.max(YD[0], v));

/** Altura de cada pedido na figura: os minutos de entrega (o pedido esquecido bate no teto). */
const minuteHeights = ORDERS.map((o) => (o.minutes > OUTLIER_MIN ? 31 : 2 + (24 * o.minutes) / 75));
const describeOrder = (i: number) => {
  const o = ORDERS[i];
  if (!o) return '';
  const kind = i < TRAIN_SIZE ? 'treino' : 'teste';
  return `pedido ${i + 1} (${kind}) · ${o.minutes} min · ${cleanText(o.district)}`;
};

const PROBLEM_LABEL: Record<Problem, string> = {
  texto: 'texto do bairro',
  unidade: 'distância em metros',
  faltante: 'preparo faltando',
  outlier: 'pedido esquecido',
};

function tone(m: number | null): Tone {
  if (m === null || !Number.isFinite(m)) return 'critical';
  return m < 5 ? 'healthy' : m < 12 ? 'pressured' : 'critical';
}

const minutes = (m: number | null) => (m === null || !Number.isFinite(m) ? 'divergiu' : `${fmt(m)} min`);

interface ChoiceProps<T extends string | boolean | number> {
  label: string;
  value: T;
  options: { v: T; t: string }[];
  onChange: (v: T) => void;
}

function Choice<T extends string | boolean | number>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div className="controls">
      <span className="lab-note">{label}</span>
      <div className="segmented small" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.v)} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
            {o.t}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Previsto × real para os 6 pedidos de teste: na diagonal tracejada, a previsão é perfeita. */
function PredPlot({ pred, real, label }: { pred: number[] | null; real: number[]; label: string }) {
  return (
    <Plot
      s={S}
      xd={XD}
      yd={YD}
      xTicks={[20, 30, 40, 50, 60, 70]}
      yTicks={[0, 30, 60, 90, 120]}
      xLabel="real (min)"
      yLabel="previsto (min)"
      label={label}
    >
      <line className="ghost-line" x1={S.x(XD[0])} y1={S.y(XD[0])} x2={S.x(XD[1])} y2={S.y(XD[1])} />
      {pred
        ? real.map((y, i) => {
            const p = pred[i] ?? y;
            const t = tone(Math.abs(p - y));
            return (
              <g key={i}>
                <line className={`residual tone-${t}`} x1={S.x(y)} x2={S.x(y)} y1={S.y(clampY(y))} y2={S.y(clampY(p))} />
                <circle className={`pt hi tone-${t === 'healthy' ? 'healthy' : 'critical'}`} cx={S.x(y)} cy={S.y(clampY(p))} r={4} />
              </g>
            );
          })
        : null}
    </Plot>
  );
}

function Body({ step }: { step: number }) {
  const [marked, setMarked] = useState<number[]>([]);
  const [reveal, setReveal] = useState(false);
  const [opts, setOpts] = useState<PrepOptions>(RAW);
  const [scale, setScale] = useState(false);
  const [lr, setLr] = useState(0.1);

  const set = <K extends keyof PrepOptions>(k: K, v: PrepOptions[K]) => setOpts({ ...opts, [k]: v });
  const ev = evaluate(opts);

  const step2Controls = (
    <>
      <Choice
        label="distância em metros"
        value={opts.fixUnits}
        options={[
          { v: false, t: 'Deixar' },
          { v: true, t: 'Converter para km' },
        ]}
        onChange={(v) => set('fixUnits', v)}
      />
      <Choice<Missing>
        label="preparo faltando"
        value={opts.missing}
        options={[
          { v: 'drop', t: 'Apagar a linha' },
          { v: 'median', t: 'Preencher com a mediana' },
        ]}
        onChange={(v) => set('missing', v)}
      />
      <Choice
        label="pedido de 600 min"
        value={opts.removeOutlier}
        options={[
          { v: false, t: 'Manter' },
          { v: true, t: 'Remover do treino' },
        ]}
        onChange={(v) => set('removeOutlier', v)}
      />
    </>
  );

  const step3Controls = (
    <>
      <Choice
        label="texto do bairro"
        value={opts.fixText}
        options={[
          { v: false, t: 'Como veio' },
          { v: true, t: 'strip + lower' },
        ]}
        onChange={(v) => set('fixText', v)}
      />
      <Choice<DistrictCoding>
        label="bairro no modelo"
        value={opts.district}
        options={[
          { v: 'none', t: 'Ignorar' },
          { v: 'codes', t: 'Números 1, 2, 3, 4' },
          { v: 'onehot', t: 'One-hot' },
        ]}
        onChange={(v) => set('district', v)}
      />
    </>
  );

  const errorReadouts = (
    <div className="readouts">
      <Readout label="erro médio" value={minutes(ev.mae)} tone={tone(ev.mae)} hint="nos 6 pedidos de teste" />
      <Readout label="treino" value={`${ev.trainRows} pedidos`} hint={`de ${TRAIN_SIZE}`} />
    </div>
  );

  if (step === 0) {
    const hits = marked.filter((i) => PROBLEM_ROWS.includes(i)).length;
    const toggle = (i: number) => setMarked(marked.includes(i) ? marked.filter((k) => k !== i) : [...marked, i]);
    const bad = (i: number, p: Problem) => (reveal && PROBLEMS[i]?.includes(p) ? 'num tone-text-critical' : 'num');
    return (
      <StepLayout
        text={
          <>
            <p>
              Um app de delivery (dados simulados, como os de um app tipo iFood) quer prever{' '}
              <strong>em quantos minutos</strong> um pedido chega. Temos 24 pedidos antigos: distância,
              bairro, hora, chuva, itens, tempo de preparo e o alvo, os minutos de entrega.
            </p>
            <p>Dado de verdade quase nunca vem limpo. Procure quatro tipos de problema na tabela:</p>
            <ul>
              <li>
                <strong>Texto inconsistente</strong>: o mesmo bairro escrito de jeitos diferentes.
              </li>
              <li>
                <strong>Unidades misturadas</strong>: uma distância que só pode estar em metros.
              </li>
              <li>
                <strong>Valores faltantes</strong>: o restaurante não informou o preparo.
              </li>
              <li>
                <strong>Outlier</strong>: um valor absurdo, como uma entrega de 10 horas.
              </li>
            </ul>
            <Callout title="Lixo entra, lixo sai">
              <p>
                Treinando com os dados assim, o erro médio no teste é de {fmt(RAW_MAE, 0)} minutos.
                Nenhum algoritmo conserta dado ruim sozinho.
              </p>
            </Callout>
          </>
        }
        figure={
          <Bars
            label="Os 24 pedidos; a altura é o tempo de entrega"
            caption={reveal ? 'Acesos: os pedidos com algum problema.' : 'Acesos: os pedidos que você marcou.'}
            rows={ROWS}
            cols={COLS}
            maxH={31}
            scale={fitScale(ROWS, COLS)}
            heights={minuteHeights}
            hi={reveal ? PROBLEM_ROWS : marked}
            describe={describeOrder}
          />
        }
        lab={
          <div className="lab">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>
                    dist.<span className="unit"> km</span>
                  </th>
                  <th>bairro</th>
                  <th>hora</th>
                  <th>chuva</th>
                  <th>itens</th>
                  <th>
                    preparo<span className="unit"> min</span>
                  </th>
                  <th className="label-col">
                    entrega<span className="unit"> min</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ORDERS.map((o, i) => (
                  <tr key={i} className={marked.includes(i) ? 'active' : undefined} onClick={() => toggle(i)}>
                    <td className="num">{i + 1}</td>
                    <td className={bad(i, 'unidade')}>{fmt(o.distance, o.distance > 100 ? 0 : 1)}</td>
                    <td className={reveal && PROBLEMS[i]?.includes('texto') ? 'tone-text-critical' : undefined}>
                      “{o.district}”
                    </td>
                    <td className="num">{o.hour}h</td>
                    <td>{o.rain ? 'sim' : 'não'}</td>
                    <td className="num">{o.items}</td>
                    <td className={bad(i, 'faltante')}>{o.prep === null ? '—' : o.prep}</td>
                    <td className={`label-col ${bad(i, 'outlier')}`}>{o.minutes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="readouts">
              <Readout label="marcados" value={String(marked.length)} hint="clique numa linha" />
              <Readout
                label="achados"
                value={`${hits} de ${PROBLEM_ROWS.length}`}
                tone={hits === PROBLEM_ROWS.length ? 'healthy' : 'ok'}
                hint="linhas com problema"
              />
            </div>
            <div className="row">
              <button type="button" className="button" onClick={() => setReveal(!reveal)}>
                {reveal ? 'Esconder os problemas' : 'Mostrar os problemas'}
              </button>
            </div>
            {reveal ? (
              <p className="lab-note">
                {(Object.keys(PROBLEM_LABEL) as Problem[])
                  .map((p) => `${PROBLEM_LABEL[p]}: ${PROBLEMS.filter((x) => x.includes(p)).length}`)
                  .join(' · ')}
              </p>
            ) : null}
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const dropped = ORDERS.flatMap((o, i) =>
      i < TRAIN_SIZE && ((opts.missing === 'drop' && o.prep === null) || (opts.removeOutlier && o.minutes > OUTLIER_MIN))
        ? [i]
        : [],
    );
    const outlier = ORDERS.findIndex((o) => o.minutes > OUTLIER_MIN);
    return (
      <StepLayout
        text={
          <>
            <p>
              O preparo faltou em 5 pedidos. <strong>Apagar a linha</strong> é simples, mas joga fora
              a distância, o bairro e a entrega daquele pedido. <strong>Preencher com a mediana</strong>{' '}
              (o valor do meio, aqui {fmt(prepare(opts).prepMedian, 0)} min) mantém o pedido com um palpite razoável.
            </p>
            <p>
              Mediana, e não média, porque ela não é puxada por valores extremos. E o pedido de 600 min
              não é uma entrega de verdade: alguém esqueceu de fechar. A regressão tenta agradá-lo e
              entorta a previsão de todos os outros.
            </p>
            <Formula>erro médio (MAE) = média de |previsto − real|</Formula>
            <p className="muted">
              O erro é medido nos 6 pedidos mais recentes, guardados para teste. Teste as combinações.
            </p>
          </>
        }
        figure={
          <Bars
            label="Os 24 pedidos; apagados os que saem do treino"
            caption="Apagados: pedidos que ficam fora do treino. O ponto marca o pedido esquecido."
            rows={ROWS}
            cols={COLS}
            maxH={31}
            scale={fitScale(ROWS, COLS)}
            heights={minuteHeights}
            lo={dropped}
            mark={outlier}
            describe={(i) => `${describeOrder(i)}${dropped.includes(i) ? ' · fora do treino' : ''}`}
          />
        }
        lab={
          <div className="lab">
            <PredPlot pred={ev.pred} real={ev.testY} label={`Previsto contra real nos pedidos de teste; erro médio ${minutes(ev.mae)}`} />
            {step2Controls}
            {errorReadouts}
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const names = districtNames(opts.fixText, ORDERS.slice(0, HOT));
    const nameOf = (i: number) => {
      const o = ORDERS[i];
      return o ? (opts.fixText ? cleanText(o.district) : o.district) : '';
    };
    const oneHot = names.flatMap((nm) => ORDERS.slice(0, HOT).map((_, i) => (nameOf(i) === nm ? 14 : 1)));
    return (
      <StepLayout
        text={
          <>
            <p>
              A regressão só entende números, mas bairro é texto. Primeiro padronize o texto:{' '}
              <code>strip</code> tira os espaços e <code>lower</code> deixa tudo minúsculo. Senão
              “PINHEIROS” e “Pinheiros” viram bairros diferentes.
            </p>
            <p>
              A tentação é numerar: Moema = 1, Pinheiros = 2, Santana = 3, Tatuapé = 4. Isso diz ao
              modelo que Tatuapé vale “4 Moemas” e que Pinheiros fica “entre” Moema e Santana. Bairro
              não tem ordem.
            </p>
            <p>
              O certo é o <strong>one-hot</strong>: uma coluna 0/1 por bairro. Cada pedido tem um único
              1, na coluna do seu bairro, e o modelo aprende quantos minutos cada bairro soma.
            </p>
          </>
        }
        figure={
          <Bars
            label="One-hot: uma fileira por bairro, um bloco alto onde o pedido é daquele bairro"
            caption={`Os ${HOT} primeiros pedidos: ${names.length} fileiras = ${names.length} “bairros”${opts.fixText ? '.' : ' (texto sujo: bairros repetidos).'}`}
            rows={names.length}
            cols={HOT}
            maxH={15}
            scale={fitScale(names.length, HOT)}
            heights={oneHot}
            describe={(i) => `“${names[Math.floor(i / HOT)] ?? ''}” · pedido ${(i % HOT) + 1}: ${nameOf(i % HOT) === names[Math.floor(i / HOT)] ? 1 : 0}`}
          />
        }
        lab={
          <div className="lab">
            <PredPlot pred={ev.pred} real={ev.testY} label={`Previsto contra real nos pedidos de teste; erro médio ${minutes(ev.mae)}`} />
            {step3Controls}
            {step2Controls}
            {errorReadouts}
            <p className="lab-note">colunas: {ev.columns.join(', ')}</p>
          </div>
        }
      />
    );
  }

  const gd = evaluateGd(opts, scale, lr, STEPS);
  const sdHeights = SPREADS.map((sd) => (scale ? 7 : 2 + 5 * sd));
  return (
    <StepLayout
      text={
        <>
          <p>
            A hora vai de 11 a 22, chovendo é 0 ou 1, o preparo vai de 12 a 32. No{' '}
            <strong>gradiente descendente</strong> isso atrapalha: o passo bom para uma coluna é
            grande demais para outra, e o treino diverge ou anda devagar. Modelos de distância (como
            k-vizinhos) também sofrem: a coluna de números maiores manda em tudo.
          </p>
          <Formula>z = (x − média) / desvio</Formula>
          <p>
            <strong>Padronizar</strong> deixa cada coluna com média 0 e desvio 1. A melhor reta não
            muda; o caminho até ela, sim. Compare: {STEPS} passos, com e sem escala.
          </p>
          <Callout title="Regra de ouro">
            <p>
              Mediana, média, desvio, lista de bairros: tudo o que a preparação “aprende” sai{' '}
              <strong>só do treino</strong> e é reaplicado igual no teste. Usar o teste nessa conta é{' '}
              <em>vazamento de dados</em>: o erro medido fica otimista. No scikit-learn, um{' '}
              <code>Pipeline</code> cuida disso.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label="O desvio de cada coluna numérica"
          caption={scale ? 'Padronizadas: toda coluna com o mesmo desvio, 1.' : 'Sem escala: cada coluna espalha de um jeito.'}
          rows={1}
          cols={SPREADS.length}
          maxH={30}
          scale={fitScale(1, SPREADS.length)}
          heights={sdHeights}
          describe={(i) => `${NUMERIC[i] ?? ''} · desvio ${scale ? '1,0' : fmt(SPREADS[i] ?? 0)}`}
        />
      }
      lab={
        <div className="lab">
          <PredPlot
            pred={gd.pred}
            real={gd.testY}
            label={`Previsto contra real depois de ${STEPS} passos de gradiente; erro ${minutes(gd.mae)}`}
          />
          <Choice
            label="padronizar"
            value={scale}
            options={[
              { v: false, t: 'Não' },
              { v: true, t: 'Sim (média e desvio do treino)' },
            ]}
            onChange={setScale}
          />
          <Choice
            label="taxa de aprendizado η"
            value={lr}
            options={[0.001, 0.01, 0.1].map((v) => ({ v, t: String(v).replace('.', ',') }))}
            onChange={setLr}
          />
          <div className="readouts">
            <Readout label={`após ${STEPS} passos`} value={minutes(gd.mae)} tone={tone(gd.mae)} hint="gradiente descendente" />
            <Readout label="mínimos quadrados" value={minutes(gd.exactMae)} hint="a melhor reta, direto" />
          </div>
          <p className="lab-note num">
            {scale
              ? `do treino: ${NUMERIC.map((c, j) => `${c} ${fmt(gd.means[j] ?? 0)} ± ${fmt(gd.sds[j] ?? 0)}`).join(' · ')}`
              : gd.mae === null
                ? 'Sem escala, cada passo cai mais longe: o erro explode.'
                : 'Sem escala, só um passo minúsculo não explode, e ele quase não sai do lugar.'}
          </p>
          {opts.district !== 'onehot' || !opts.removeOutlier ? (
            <p className="lab-note">Dica: volte aos passos 2 e 3 e escolha a melhor preparação antes.</p>
          ) : null}
        </div>
      }
    />
  );
}

export const lesson5: LessonDef = {
  id: 'preparando-dados',
  title: 'Limpando e preparando os dados',
  summary: 'Pedidos de delivery: texto sujo, faltantes, outliers, one-hot e padronização, medindo o erro a cada etapa.',
  minutes: 12,
  steps: ['Dados sujos', 'Faltantes e outliers', 'Categorias viram números', 'Mesma escala'],
  quiz: [
    {
      q: 'O bairro aparece como “Pinheiros”, “pinheiros ” e “PINHEIROS”. O que fazer antes de codificar?',
      options: [
        'Apagar as linhas com bairro escrito diferente',
        'Deixar assim: são três bairros',
        'Padronizar o texto (tirar espaços e passar para minúsculas)',
        'Trocar cada jeito de escrever por um número',
      ],
      answer: 2,
      why: 'É o mesmo bairro. Com strip + lower os três viram “pinheiros”, e o one-hot cria uma coluna só.',
    },
    {
      q: 'Por que não codificar os bairros como Moema = 1, Pinheiros = 2, Santana = 3, Tatuapé = 4?',
      options: [
        'Porque números ocupam mais memória',
        'Porque cria uma ordem e distâncias entre bairros que não existem',
        'Porque a regressão não aceita números inteiros',
        'Não há problema: é o mesmo que one-hot',
      ],
      answer: 1,
      why: 'Com códigos, o modelo soma “minutos por unidade de bairro”: Tatuapé vira 4 vezes Moema. O one-hot dá a cada bairro o seu próprio peso.',
    },
    {
      q: 'De onde devem sair a mediana para preencher faltantes e a média e o desvio da padronização?',
      options: [
        'Só do treino, reaplicando os mesmos valores no teste',
        'Do conjunto todo, treino e teste juntos',
        'Só do teste, que representa os dados novos',
        'Cada conjunto calcula os seus',
      ],
      answer: 0,
      why: 'O teste finge ser o futuro. Se ele entra na conta, vaza informação e o erro medido fica otimista.',
    },
  ],
  python: python5,
  challenge: challenge5,
  Body,
};
