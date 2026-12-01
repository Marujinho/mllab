import { useState } from 'react';
import { fmt } from '../data/apartments';
import { PAIRS } from '../data/dating';
import {
  bestK,
  columnShare,
  distance,
  fit,
  kCurve,
  K_VALUES,
  predict,
  squaredDiffs,
  TEST,
  toVec,
  TRAIN,
  transform,
  type Model,
  type Prediction,
} from '../data/knn';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge15, python15 } from './py/l15';
import type { LessonDef } from './types';

/** Escala da figura isométrica para a grade caber no quadro (cerca de 280 de largura). */
const fitScale = (rows: number, cols: number) => Math.min(3.2, 280 / ((cols * 16 + rows * 16 + 16) * Math.SQRT1_2));

const N_TRAIN = TRAIN.length;
const GRID_COLS = 15;
const GRID_ROWS = N_TRAIN / GRID_COLS;
const SCALED = fit(TRAIN, true);
const RAW = fit(TRAIN, false);
const CURVE = kCurve(K_VALUES, true);
const CURVE_RAW = kCurve(K_VALUES, false);
const BEST = bestK(CURVE);
const BEST_I = Math.max(0, K_VALUES.indexOf(BEST));
const SHARE_RAW = columnShare(RAW.X);
const SHARE_Z = columnShare(SCALED.X);
const MATCH_RATE = TRAIN.filter((s) => s.match).length / N_TRAIN;

/** Os swipes da aula 4 (dados de dating.ts): Ana vendo Bruno é o ponto de partida. */
const N_PAIRS = PAIRS.length;
const ANA_BRUNO = Math.max(0, PAIRS.findIndex((p) => p.fromName === 'Ana' && p.toName === 'Bruno'));
const pairVec = (i: number) => {
  const p = PAIRS[i];
  return p ? [p.km, p.common] : [0, 0];
};
const pairName = (i: number) => {
  const p = PAIRS[i];
  return p ? `${p.fromName} viu ${p.toName}` : '';
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
const km = (v: number) => `${fmt(v, 1)} km`;
const num2 = (v: number) => fmt(v, 2);
const START = { km: 5, common: 3 };
const K_MAX = K_VALUES[K_VALUES.length - 1] ?? N_TRAIN;

const XD: [number, number] = [0, 26];
const YD: [number, number] = [-0.6, 3.6];
const S = makeScale(XD, YD);
/** Espalha os pontos na vertical (interesses são inteiros) para não se sobreporem. */
const jitter = (i: number) => (((i * 37) % 11) / 10 - 0.5) * 0.5;

/** Os swipes do treino no plano km × interesses, com o swipe novo e os seus k vizinhos. */
function NeighborPlot({ who, pred, model }: { who: { km: number; common: number }; pred: Prediction; model: Model }) {
  const near = new Set(pred.near.map((n) => n.index));
  return (
    <Plot
      s={S}
      xd={XD}
      yd={YD}
      xTicks={[0, 5, 10, 15, 20, 25]}
      yTicks={[0, 1, 2, 3]}
      xLabel="distância (km)"
      yLabel="interesses em comum"
      label={`Swipes do treino; o swipe novo (${km(who.km)}, ${who.common} interesses) e os seus ${pred.n} vizinhos: ${pred.yes} deram match`}
    >
      {TRAIN.map((r, i) =>
        near.has(i) ? null : <circle key={i} className={`pt${r.match ? '' : ' dim'}`} cx={S.x(r.km)} cy={S.y(r.common + jitter(i))} r={2.4} />,
      )}
      {pred.near.map((n) => {
        const r = TRAIN[n.index];
        return r ? (
          <line
            key={`l${n.index}`}
            className={`residual tone-${r.match ? 'healthy' : 'critical'}`}
            x1={S.x(who.km)}
            y1={S.y(who.common)}
            x2={S.x(r.km)}
            y2={S.y(r.common + jitter(n.index))}
          />
        ) : null;
      })}
      {pred.near.map((n) => {
        const r = TRAIN[n.index];
        return r ? (
          <circle
            key={`n${n.index}`}
            className={`pt hi tone-${r.match ? 'healthy' : 'critical'}`}
            cx={S.x(r.km)}
            cy={S.y(r.common + jitter(n.index))}
            r={4}
          />
        ) : null;
      })}
      <circle className="pt hi" cx={S.x(who.km)} cy={S.y(who.common)} r={5.5} />
      <text className="tick" x={S.x(who.km) + 8} y={S.y(who.common) - 8}>
        novo
      </text>
      {model.scaled ? null : <text className="tick" x={S.x(XD[1])} y={S.y(YD[1]) + 2} textAnchor="end">sem escala</text>}
    </Plot>
  );
}

const LEGEND = 'escuro: deu match · claro: não deu · coloridos: os vizinhos (verde: match, vermelho: não)';

function Body({ step }: { step: number }) {
  const [a, setA] = useState(ANA_BRUNO);
  const [b, setB] = useState(0);
  const [who, setWho] = useState(START);
  const [k, setK] = useState(9);
  const [ki, setKi] = useState(0);
  const [scaled, setScaled] = useState(false);

  const whoControls = (
    <div className="controls">
      <Slider label="km" value={who.km} min={0.5} max={25} step={0.5} onChange={(v) => setWho({ ...who, km: v })} display={km(who.km)} />
      <Slider
        label="interesses"
        value={who.common}
        min={0}
        max={3}
        step={1}
        onChange={(v) => setWho({ ...who, common: v })}
        display={String(who.common)}
      />
    </div>
  );

  const neighborTable = (pred: Prediction, model: Model) => (
    <table className="data-table">
      <thead>
        <tr>
          <th>#</th>
          <th>km</th>
          <th>interesses</th>
          <th>distância</th>
          <th>match?</th>
        </tr>
      </thead>
      <tbody>
        {pred.near.slice(0, 9).map((n, i) => {
          const r = TRAIN[n.index];
          return r ? (
            <tr key={n.index}>
              <td className="num">{i + 1}</td>
              <td className="num">{fmt(r.km, 1)}</td>
              <td className="num">{r.common}</td>
              <td className="num">{num2(n.distance)}</td>
              <td className={`tone-text-${r.match ? 'healthy' : 'critical'}`}>{r.match ? 'sim' : 'não'}</td>
            </tr>
          ) : null;
        })}
      </tbody>
      {pred.near.length > 9 || !model.scaled ? (
        <caption className="lab-note">
          {pred.near.length > 9 ? `mais ${pred.near.length - 9} vizinhos fora da tabela. ` : ''}
          {model.scaled ? '' : 'Distância em km e interesses crus.'}
        </caption>
      ) : null}
    </table>
  );

  if (step === 0) {
    const va = pairVec(a);
    const vb = pairVec(b);
    const sq = squaredDiffs(va, vb);
    const d = distance(va, vb);
    const dists = PAIRS.map((_, i) => distance(va, pairVec(i)));
    const dmax = Math.max(...dists) || 1;
    const closest = dists
      .map((v, i) => ({ v, i }))
      .filter((x) => x.i !== a)
      .sort((x, y) => x.v - y.v || x.i - y.i)
      .slice(0, 5);
    return (
      <StepLayout
        text={
          <>
            <p>
              Lembra do app de namoro da aula 4? Cada swipe virou uma linha com a <strong>distância</strong> entre
              os dois perfis e os <strong>interesses em comum</strong>. Com duas colunas, cada swipe é um{' '}
              <strong>ponto</strong> num plano.
            </p>
            <p>
              Apps de namoro mostram “perfis parecidos com o seu”, e o KNN parte da mesma ideia: parecido é <strong>perto</strong>. A
              distância entre dois pontos é a de Pitágoras, coluna a coluna:
            </p>
            <Formula>d = √((km₁ − km₂)² + (int₁ − int₂)²)</Formula>
            <p className="muted">
              Escolha dois swipes. Repare: nessa conta, 1 km pesa o mesmo que 1 interesse. Guarde isso para o passo 4.
            </p>
          </>
        }
        figure={
          <Bars
            label={`Os ${N_PAIRS} swipes da aula 4; a altura é o quanto cada um se parece com “${pairName(a)}”`}
            caption="Alto = parecido (perto). O ponto é o swipe A; aceso, o swipe B."
            rows={4}
            cols={N_PAIRS / 4}
            maxH={24}
            scale={1.9}
            heights={dists.map((v) => 2 + 22 * (1 - v / dmax))}
            hi={[b]}
            mark={a}
            describe={(i) => `${pairName(i)} · ${km(PAIRS[i]?.km ?? 0)} · ${PAIRS[i]?.common ?? 0} interesses · d = ${num2(dists[i] ?? 0)}`}
          />
        }
        lab={
          <div className="lab">
            <div className="controls">
              <Slider label="swipe A" value={a} min={0} max={N_PAIRS - 1} step={1} onChange={setA} display={pairName(a)} />
              <Slider label="swipe B" value={b} min={0} max={N_PAIRS - 1} step={1} onChange={setB} display={pairName(b)} />
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th />
                  <th>km</th>
                  <th>interesses</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>A · {pairName(a)}</td>
                  <td className="num">{fmt(va[0] ?? 0, 1)}</td>
                  <td className="num">{va[1]}</td>
                </tr>
                <tr>
                  <td>B · {pairName(b)}</td>
                  <td className="num">{fmt(vb[0] ?? 0, 1)}</td>
                  <td className="num">{vb[1]}</td>
                </tr>
                <tr>
                  <td>diferença²</td>
                  <td className="num">{num2(sq[0] ?? 0)}</td>
                  <td className="num">{num2(sq[1] ?? 0)}</td>
                </tr>
              </tbody>
            </table>
            <div className="readouts">
              <Readout label="distância" value={num2(d)} tone={d < 2 ? 'healthy' : d < 6 ? 'pressured' : 'critical'} hint={`√(${num2(sq[0] ?? 0)} + ${num2(sq[1] ?? 0)})`} />
              <Readout label="peso do km" value={pct((sq[0] ?? 0) / ((sq[0] ?? 0) + (sq[1] ?? 0) || 1))} hint="na soma dos quadrados" />
            </div>
            <p className="lab-note num">
              mais parecidos com A: {closest.map((x) => `${pairName(x.i)} (${num2(x.v)})`).join(' · ')}
            </p>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const pred = predict(SCALED, who, k);
    const qz = transform(SCALED.scaler, toVec(who));
    const tone: Tone = pred.match ? 'healthy' : 'critical';
    const order = new Map(pred.near.map((n, i) => [n.index, i]));
    return (
      <StepLayout
        text={
          <>
            <p>
              Agora o app quer prever: <strong>esse swipe vai dar match?</strong> O KNN (k vizinhos mais próximos)
              não aprende fórmula nenhuma. Ele guarda os {N_TRAIN} swipes antigos e, para um novo, faz três coisas:
            </p>
            <ol>
              <li>mede a distância até cada swipe antigo;</li>
              <li>
                pega os <strong>k mais perto</strong>;
              </li>
              <li>
                eles <strong>votam</strong>: a maioria decide. A fração de votos é a chance.
              </li>
            </ol>
            <p>
              Aqui as colunas já estão padronizadas, como na aula 5 (o passo 4 mostra por quê). Use k ímpar: com k par
              pode dar empate, e o empate fica com “sem match”, como no scikit-learn.
            </p>
          </>
        }
        figure={
          <Bars
            label={`Os ${N_TRAIN} swipes do treino; a altura é o quanto cada um está perto do swipe novo`}
            caption={`Alto = perto. Acesos: os ${pred.n} vizinhos que votam.`}
            rows={GRID_ROWS}
            cols={GRID_COLS}
            maxH={26}
            scale={fitScale(GRID_ROWS, GRID_COLS)}
            heights={SCALED.X.map((x) => 2 + 24 / (1 + 2 * distance(x, qz)))}
            hi={pred.near.map((n) => n.index)}
            describe={(i) => {
              const r = TRAIN[i];
              const pos = order.get(i);
              return r ? `${km(r.km)} · ${r.common} interesses · ${r.match ? 'match' : 'sem match'}${pos === undefined ? '' : ` · vizinho ${pos + 1}`}` : '';
            }}
          />
        }
        lab={
          <div className="lab">
            <NeighborPlot who={who} pred={pred} model={SCALED} />
            {whoControls}
            <div className="controls">
              <Slider label="k" value={k} min={1} max={25} step={1} onChange={setK} display={String(k)} />
            </div>
            <div className="readouts">
              <Readout label="votos" value={`${pred.yes} de ${pred.n}`} hint="deram match" />
              <Readout label="previsão" value={pred.match ? 'match' : 'sem match'} tone={tone} hint={`chance ${pct(pred.n ? pred.yes / pred.n : 0)}`} />
            </div>
            {neighborTable(pred, SCALED)}
            <p className="lab-note">{LEGEND}</p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const i = Math.min(ki, K_VALUES.length - 1);
    const point = CURVE[i] ?? { k: 1, train: 0, test: 0 };
    const cols = CURVE.length;
    const dx: [number, number] = [0, cols - 1];
    const dy: [number, number] = [0.5, 1];
    const ds = makeScale(dx, dy);
    const trainPath = 'M' + CURVE.map((p, j) => `${ds.x(j).toFixed(1)} ${ds.y(p.train).toFixed(1)}`).join('L');
    return (
      <StepLayout
        text={
          <>
            <p>
              Com <strong>k = 1</strong>, cada swipe do treino é o vizinho mais perto de si mesmo: acerto de 100% no
              treino. É decoreba. Um swipe azarado (perto e com tudo em comum, mas sem match) já muda a resposta de
              quem cair ali do lado.
            </p>
            <p>
              Com <strong>k enorme</strong>, todo mundo vota em tudo. Com k = {K_MAX} a resposta é sempre a da
              maioria do app ({pct(1 - MATCH_RATE)} dos swipes não dão match): a fronteira <strong>borra</strong> e o
              modelo diz “sem match” para todo mundo.
            </p>
            <p className="muted">
              Como a profundidade da árvore na aula 7, k se escolhe em dados que o modelo nunca viu; aqui,{' '}
              {TEST.length} swipes de teste. Num projeto de verdade, use uma validação (ou validação
              cruzada) e guarde o teste para o fim. A linha cheia é o treino; a tracejada, o teste.
            </p>
          </>
        }
        figure={
          <Bars
            label="Acerto por k: fileira de trás, treino; da frente, teste"
            caption={`k = ${point.k}. O ponto marca o melhor acerto no teste (k = ${BEST}).`}
            rows={2}
            cols={cols}
            maxH={30}
            scale={fitScale(2, cols)}
            heights={[...CURVE.map((p) => 2 + 28 * p.train), ...CURVE.map((p) => 2 + 28 * p.test)]}
            hi={[i, cols + i]}
            mark={cols + BEST_I}
            describe={(j) => {
              const p = CURVE[j % cols];
              return p ? `k = ${p.k} · ${j < cols ? 'treino' : 'teste'} ${pct(j < cols ? p.train : p.test)}` : '';
            }}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={ds}
              xd={dx}
              yd={dy}
              xTicks={CURVE.map((_, j) => j).filter((j) => j % 2 === 0)}
              yTicks={[0.5, 0.6, 0.7, 0.8, 0.9, 1]}
              fmtX={(j) => String(K_VALUES[j] ?? '')}
              fmtY={pct}
              xLabel="k (vizinhos)"
              yLabel="acerto"
              label={`Acerto no treino e no teste por k; com k = ${point.k}, treino ${pct(point.train)} e teste ${pct(point.test)}`}
            >
              <path className="curve" d={trainPath} />
              {CURVE.slice(1).map((p, j) => {
                const q = CURVE[j] ?? p;
                return <line key={j} className="ghost-line" x1={ds.x(j)} y1={ds.y(q.test)} x2={ds.x(j + 1)} y2={ds.y(p.test)} />;
              })}
              {CURVE.map((p, j) => (
                <g key={p.k}>
                  <circle className="pt" cx={ds.x(j)} cy={ds.y(p.train)} r={2.6} />
                  <circle className="pt dim" cx={ds.x(j)} cy={ds.y(p.test)} r={2.6} />
                </g>
              ))}
              <line className="probe" x1={ds.x(i)} x2={ds.x(i)} y1={ds.y(dy[0])} y2={ds.y(dy[1])} />
              <circle className="pt hi" cx={ds.x(i)} cy={ds.y(point.train)} r={4.5} />
              <circle className={`pt hi tone-${i === BEST_I ? 'healthy' : 'critical'}`} cx={ds.x(i)} cy={ds.y(point.test)} r={4.5} />
            </Plot>
            <div className="controls">
              <Slider label="k" value={i} min={0} max={K_VALUES.length - 1} step={1} onChange={setKi} display={String(point.k)} />
            </div>
            <div className="readouts">
              <Readout label="treino" value={pct(point.train)} />
              <Readout
                label="teste"
                value={pct(point.test)}
                tone={i === BEST_I ? 'healthy' : point.test < (CURVE[BEST_I]?.test ?? 0) - 0.1 ? 'critical' : 'pressured'}
              />
              <Readout label="diagnóstico" value={i === 0 ? 'decorou' : point.train <= 1 - MATCH_RATE + 1e-9 ? 'borrou' : 'equilíbrio'} />
            </div>
          </div>
        }
      />
    );
  }

  const model = scaled ? SCALED : RAW;
  const pred = predict(model, who, BEST);
  const other = predict(scaled ? RAW : SCALED, who, BEST);
  const share = scaled ? SHARE_Z : SHARE_RAW;
  const acc = (scaled ? CURVE : CURVE_RAW)[BEST_I]?.test ?? 0;
  const changed = pred.near.filter((n) => !other.near.some((o) => o.index === n.index)).length;
  return (
    <StepLayout
      text={
        <>
          <p>
            No treino, o km vai de 0,5 a 25; os interesses, de 0 a 3. Sem escala, uma diferença de 5 km pesa 25 vezes
            mais que um interesse a mais. Os “vizinhos” viram só “quem mora perto”, e os interesses, que são o que mais
            separa match de não match, quase somem da conta.
          </p>
          <p>
            Por isso o KNN pede <strong>padronizar</strong> (aula 5): z = (x − média) / desvio, com média e desvio
            do treino. No scikit-learn, <code>make_pipeline(StandardScaler(), KNeighborsClassifier())</code>.
          </p>
          <Callout title="Quando usar KNN">
            <p>
              Bom para <strong>recomendação</strong> e “parecidos com você”, com poucos dados e poucas colunas: não
              treina nada e explica a resposta com exemplos (“gente como você deu match”). Ruim com milhões de linhas
              (compara com todas a cada previsão) e com dezenas de colunas, em que tudo fica longe de tudo. Aí, uma
              árvore ou uma floresta costuma ir melhor.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label="Quanto cada coluna pesa, em média, na distância entre os swipes"
          caption={scaled ? 'Padronizado: cada coluna pesa metade.' : 'Sem escala: o km manda na distância.'}
          rows={1}
          cols={2}
          maxH={30}
          scale={fitScale(1, 2)}
          heights={share.map((v) => 2 + 28 * v)}
          hi={[(share[0] ?? 0) >= (share[1] ?? 0) ? 0 : 1]}
          describe={(i) => `${i === 0 ? 'km' : 'interesses'} · ${pct(share[i] ?? 0)} da distância`}
        />
      }
      lab={
        <div className="lab">
          <NeighborPlot who={who} pred={pred} model={model} />
          <div className="controls">
            <span className="lab-note">padronizar</span>
            <div className="segmented small" role="group" aria-label="padronizar">
              <button type="button" aria-pressed={!scaled} onClick={() => setScaled(false)}>
                Não
              </button>
              <button type="button" aria-pressed={scaled} onClick={() => setScaled(true)}>
                Sim (média e desvio do treino)
              </button>
            </div>
          </div>
          {whoControls}
          <div className="readouts">
            <Readout label="peso do km" value={pct(share[0] ?? 0)} tone={(share[0] ?? 0) > 0.8 ? 'critical' : 'healthy'} hint="na distância" />
            <Readout label={`teste (k = ${BEST})`} value={pct(acc)} tone={scaled ? 'healthy' : 'pressured'} />
            <Readout label="previsão" value={pred.match ? 'match' : 'sem match'} tone={pred.match ? 'healthy' : 'critical'} hint={`${pred.yes} de ${pred.n} votos`} />
          </div>
          <p className="lab-note num">
            vizinhos com 3 interesses: {pred.near.filter((n) => TRAIN[n.index]?.common === 3).length} de {pred.n} · {changed} de{' '}
            {pred.n} vizinhos mudam ao {scaled ? 'tirar' : 'pôr'} a escala
          </p>
          <p className="lab-note">{LEGEND}</p>
        </div>
      }
    />
  );
}

export const lesson15: LessonDef = {
  id: 'knn',
  title: 'KNN: k vizinhos mais próximos',
  summary: 'App de namoro: distância entre perfis, os k vizinhos votam no match, o efeito de k e por que a escala muda quem é vizinho.',
  minutes: 11,
  steps: ['Parecido é perto', 'Os k vizinhos votam', 'Quanto vale k', 'Escala e quando usar'],
  quiz: [
    {
      q: 'Com k = 1, o KNN acerta 100% dos swipes do treino. Por quê?',
      options: [
        'Porque k = 1 é sempre o melhor k',
        'Porque cada swipe do treino é o vizinho mais perto de si mesmo: o modelo decorou',
        'Porque o treino foi padronizado',
        'Porque o KNN ajusta pesos até zerar o erro',
      ],
      answer: 1,
      why: 'A distância de um ponto até ele mesmo é 0, então ele vota em si. É overfitting: o acerto no teste é bem menor. k se escolhe em dados que o modelo não viu (validação).',
    },
    {
      q: 'As colunas são km (0,5 a 25) e interesses em comum (0 a 3). Sem padronizar, o que acontece?',
      options: [
        'Nada: a distância trata as colunas igualmente',
        'Os interesses passam a mandar, porque são inteiros',
        'O km domina a distância e os vizinhos viram só “quem mora perto”',
        'O KNN não roda com colunas em escalas diferentes',
      ],
      answer: 2,
      why: 'A distância soma diferenças ao quadrado: 5 km de diferença pesam 25, um interesse pesa 1. Padronizar (aula 5) dá a cada coluna o mesmo peso.',
    },
    {
      q: 'Um app com 50 milhões de perfis quer prever match em tempo real. Qual o problema do KNN puro?',
      options: [
        'Ele não sabe dar uma chance, só sim ou não',
        'Cada previsão compara o swipe novo com todos os perfis guardados: fica lento',
        'Ele precisa de rótulos para os perfis novos',
        'Ele só funciona com duas colunas',
      ],
      answer: 1,
      why: '“Treinar” o KNN é guardar os dados; o trabalho fica todo na hora de prever. Com muitos dados, é preciso índice de vizinhos aproximados ou outro modelo.',
    },
  ],
  python: python15,
  challenge: challenge15,
  Body,
};
