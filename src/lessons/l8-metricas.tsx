import { useState } from 'react';
import { fmt } from '../data/apartments';
import {
  accuracy,
  confusionAt,
  COST_FALSE_NEGATIVE,
  COST_FALSE_POSITIVE,
  FRAUD_COUNT,
  FRAUD_N,
  scoreHistogram,
  SWEEP,
  TRANSACTIONS,
  type Confusion,
} from '../data/fraud';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge8, python8 } from './py/l8';
import type { LessonDef } from './types';

const LEGIT = FRAUD_N - FRAUD_COUNT;
const NEVER = confusionAt(TRANSACTIONS, 1); // limiar 1: ninguém tem nota tão alta, nada é bloqueado
const pct = (v: number, d = 1) => `${fmt(v * 100, d)}%`;
const reais = (v: number) => `R$ ${fmt(v, 0)}`;

/* Figura: duas fileiras de 20 faixas de nota; atrás as honestas, na frente as fraudes. */
const BINS = 20;
const HIST = scoreHistogram(TRANSACTIONS, BINS);
const maxLegit = Math.max(1, ...HIST.legit);
const maxFraud = Math.max(1, ...HIST.fraud);
const HIST_H = [
  ...HIST.legit.map((c) => (c === 0 ? 0.6 : 2 + 24 * Math.sqrt(c / maxLegit))),
  ...HIST.fraud.map((c) => (c === 0 ? 0.6 : 2 + 24 * Math.sqrt(c / maxFraud))),
];
const blockedCells = (t: number) =>
  Array.from({ length: BINS }, (_, b) => b).flatMap((b) => ((b + 0.5) / BINS >= t ? [b, BINS + b] : []));
const describeBin = (i: number) => {
  const b = i % BINS;
  const fraud = i >= BINS;
  const n = (fraud ? HIST.fraud : HIST.legit)[b] ?? 0;
  return `nota ${fmt(b / BINS)}–${fmt((b + 1) / BINS)} · ${n} ${fraud ? (n === 1 ? 'fraude' : 'fraudes') : n === 1 ? 'honesta' : 'honestas'}`;
};

/* Laboratório: todas as fraudes e uma amostra das honestas (1 a cada 6), espalhadas na vertical. */
const SAMPLE = TRANSACTIONS.flatMap((t, i) => (t.fraud || i % 6 === 0 ? [{ ...t, jitter: ((i * 37) % 100) / 100 }] : []));
const XD: [number, number] = [0, 1];
const S = makeScale(XD, [0, 1]);
const stripY = (fraud: boolean, j: number) => (fraud ? 0.62 + 0.3 * j : 0.06 + 0.3 * j);

const idxOf = (t: number) => Math.min(100, Math.max(0, Math.round(t * 100)));
const rowAt = (t: number) => SWEEP[idxOf(t)];
const confAt = (t: number): Confusion => rowAt(t)?.confusion ?? NEVER;

function Strip({ t, label }: { t: number | null; label: string }) {
  return (
    <Plot
      s={S}
      xd={XD}
      yd={[0, 1]}
      xTicks={[0, 0.25, 0.5, 0.75, 1]}
      yTicks={[]}
      fmtX={(v) => fmt(v)}
      xLabel="nota do modelo (chance de fraude)"
      yLabel=""
      label={label}
    >
      <text className="tick" x={S.x(0) + 4} y={S.y(0.97)}>
        fraudes
      </text>
      <text className="tick" x={S.x(0) + 4} y={S.y(0.42)}>
        honestas (amostra)
      </text>
      {t !== null && t <= 1 ? <line className="probe" x1={S.x(t)} x2={S.x(t)} y1={S.y(0)} y2={S.y(1)} /> : null}
      {SAMPLE.map((p, i) => {
        const blocked = t !== null && p.score >= t;
        const cls = p.fraud ? `pt hi tone-${blocked ? 'healthy' : 'critical'}` : blocked ? 'pt hi' : 'pt dim';
        return <circle key={i} className={cls} cx={S.x(p.score)} cy={S.y(stripY(p.fraud, p.jitter))} r={p.fraud ? 3.6 : 2.2} />;
      })}
    </Plot>
  );
}

function Matrix({ c }: { c: Confusion }) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th />
          <th>bloqueou</th>
          <th>liberou</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>era fraude</td>
          <td className="num label-col">VP {c.tp}</td>
          <td className="num">FN {c.fn}</td>
        </tr>
        <tr>
          <td>era honesta</td>
          <td className="num">FP {c.fp}</td>
          <td className="num">VN {c.tn}</td>
        </tr>
      </tbody>
    </table>
  );
}

const LEGEND = 'verde: fraude bloqueada · vermelho: fraude que passou · escuro: cliente honesto bloqueado';

/* Curvas de precisão e recall por limiar (sem bloqueio nenhum, a precisão não existe: some da curva). */
const curve = (pick: (r: (typeof SWEEP)[number]) => number | null) =>
  SWEEP.reduce((d, r) => {
    const v = pick(r);
    if (v === null) return d;
    return `${d}${d ? 'L' : 'M'}${S.x(r.threshold).toFixed(1)} ${S.y(v).toFixed(1)}`;
  }, '');
const PREC_PATH = curve((r) => (r.confusion.tp + r.confusion.fp === 0 ? null : r.precision));
const REC_PATH = curve((r) => r.recall);

const COST_MAX = 20000;
const CS = makeScale(XD, [0, COST_MAX]);

function Body({ step }: { step: number }) {
  const [model, setModel] = useState<'never' | 'bank'>('never');
  const [t, setT] = useState(0.5);
  const [fpCost, setFpCost] = useState(COST_FALSE_POSITIVE);

  const c = confAt(t);
  const blockedHi = blockedCells(t);
  const histFigure = (caption: string, hi: number[]) => (
    <Bars
      label="Quantas transações caem em cada faixa de nota: atrás as honestas, na frente as fraudes"
      caption={caption}
      rows={2}
      cols={BINS}
      maxH={27}
      scale={1.7}
      heights={HIST_H}
      hi={hi}
      describe={describeBin}
    />
  );
  const tSlider = (
    <div className="controls">
      <Slider label="limiar" value={t} min={0} max={1} step={0.01} onChange={setT} display={fmt(t)} />
    </div>
  );

  if (step === 0) {
    const cm = model === 'never' ? NEVER : confAt(0.5);
    return (
      <StepLayout
        text={
          <>
            <p>
              Um banco recebe <strong>{FRAUD_N} compras de cartão</strong> num dia. Só{' '}
              <strong>{FRAUD_COUNT}</strong> são fraude ({pct(FRAUD_COUNT / FRAUD_N)}). Os dados são
              simulados, no formato do que um banco tem: valor, hora, se foi online e a nota que o
              modelo deu para cada compra (a chance de ser fraude).
            </p>
            <p>
              Agora um “modelo” que nem olha a compra e diz sempre <em>não é fraude</em>. Ele acerta{' '}
              {LEGIT} de {FRAUD_N}: <strong>{pct(accuracy(NEVER))} de acurácia</strong>. E não pega
              nenhuma fraude.
            </p>
            <p>
              O modelo do banco tem {pct(accuracy(confAt(0.5)))}, quase o mesmo número, mas bloqueia{' '}
              {confAt(0.5).tp} das {FRAUD_COUNT} fraudes. A acurácia não enxerga essa diferença.
            </p>
            <Callout title="Classes desbalanceadas">
              <p>
                Quando um dos lados é raro (fraude, doença, peça com defeito), chutar sempre o lado comum
                já dá acurácia alta. Aí é preciso olhar cada tipo de erro separado.
              </p>
            </Callout>
          </>
        }
        figure={histFigure(
          model === 'never'
            ? 'Nada aceso: o “nunca é fraude” não bloqueia ninguém.'
            : 'Acesas: as faixas de nota a partir de 0,5, que o banco bloqueia.',
          model === 'never' ? [] : blockedCells(0.5),
        )}
        lab={
          <div className="lab">
            <div className="segmented" role="tablist" aria-label="Modelo">
              <button type="button" role="tab" aria-selected={model === 'never'} onClick={() => setModel('never')}>
                “Nunca é fraude”
              </button>
              <button type="button" role="tab" aria-selected={model === 'bank'} onClick={() => setModel('bank')}>
                Modelo do banco
              </button>
            </div>
            <Strip t={model === 'never' ? null : 0.5} label="Transações pela nota do modelo; fraudes em cima, honestas embaixo" />
            <div className="readouts">
              <Readout label="acurácia" value={pct(accuracy(cm))} />
              <Readout
                label="fraudes pegas"
                value={`${cm.tp} de ${FRAUD_COUNT}`}
                tone={cm.tp === 0 ? 'critical' : 'healthy'}
              />
              <Readout label="clientes bloqueados à toa" value={String(cm.fp)} />
            </div>
            <p className="lab-note">{LEGEND}</p>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    return (
      <StepLayout
        text={
          <>
            <p>
              O modelo dá uma nota; o banco escolhe um <strong>limiar</strong>: nota maior ou igual a
              ele, bloqueia. Cada compra cai numa de quatro caixas, a <strong>matriz de confusão</strong>:
            </p>
            <ul>
              <li>
                <strong>VP</strong> (verdadeiro positivo): era fraude e bloqueou.
              </li>
              <li>
                <strong>FP</strong> (falso positivo): cliente honesto com o cartão travado.
              </li>
              <li>
                <strong>FN</strong> (falso negativo): a fraude passou e o banco paga.
              </li>
              <li>
                <strong>VN</strong> (verdadeiro negativo): compra honesta liberada.
              </li>
            </ul>
            <Formula>acurácia = (VP + VN) / total</Formula>
            <p className="muted">Mexa no limiar e veja as compras trocarem de caixa.</p>
          </>
        }
        figure={histFigure('Acesas: as faixas bloqueadas com o limiar atual.', blockedHi)}
        lab={
          <div className="lab">
            <Matrix c={c} />
            <Strip t={t} label={`Transações pela nota; limiar em ${fmt(t)}`} />
            {tSlider}
            <div className="readouts">
              <Readout label="acurácia" value={pct(accuracy(c))} />
              <Readout label="bloqueadas" value={String(c.tp + c.fp)} />
            </div>
            <p className="lab-note">{LEGEND}</p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const row = rowAt(t);
    const p = row?.precision ?? 0;
    const r = row?.recall ?? 0;
    const none = c.tp + c.fp === 0;
    return (
      <StepLayout
        text={
          <>
            <p>Duas perguntas que a acurácia esconde:</p>
            <Formula>
              precisão = VP / (VP + FP)
              <br />
              recall = VP / (VP + FN)
            </Formula>
            <ul>
              <li>
                <strong>Precisão</strong>: dos que bloqueei, quantos eram fraude? Baixa = muito cliente
                honesto ligando irritado na central.
              </li>
              <li>
                <strong>Recall</strong> (ou sensibilidade): das fraudes, quantas peguei? Baixo = muito
                dinheiro saindo pela porta.
              </li>
            </ul>
            <p>
              Uma puxa contra a outra: baixar o limiar pega mais fraude (recall sobe), mas trava mais
              gente honesta (precisão cai). O “nunca é fraude” tem recall 0.
            </p>
          </>
        }
        figure={histFigure('Acesas: as faixas bloqueadas com o limiar atual.', blockedHi)}
        lab={
          <div className="lab">
            <Plot
              s={S}
              xd={XD}
              yd={[0, 1]}
              xTicks={[0, 0.25, 0.5, 0.75, 1]}
              yTicks={[0, 0.5, 1]}
              fmtX={(v) => fmt(v)}
              fmtY={(v) => `${Math.round(v * 100)}%`}
              xLabel="limiar"
              yLabel="precisão e recall"
              label={`Precisão e recall para cada limiar; limiar atual ${fmt(t)}`}
            >
              <path className="curve" d={PREC_PATH} />
              <path className="ghost-line" d={REC_PATH} fill="none" />
              <line className="probe" x1={S.x(t)} x2={S.x(t)} y1={S.y(0)} y2={S.y(1)} />
              {none ? null : <circle className="pt hi" cx={S.x(t)} cy={S.y(p)} r={4} />}
              <circle className="pt hi" cx={S.x(t)} cy={S.y(r)} r={4} />
            </Plot>
            {tSlider}
            <div className="readouts">
              <Readout
                label="precisão"
                value={none ? '—' : pct(p, 0)}
                hint={none ? 'nada bloqueado' : `${c.tp} de ${c.tp + c.fp} bloqueios`}
              />
              <Readout label="recall" value={pct(r, 0)} hint={`${c.tp} de ${FRAUD_COUNT} fraudes`} tone={r < 0.5 ? 'critical' : r < 0.9 ? 'pressured' : 'healthy'} />
            </div>
            <p className="lab-note">linha cheia: precisão · tracejada: recall</p>
          </div>
        }
      />
    );
  }

  const costOf = (k: Confusion) => k.fn * COST_FALSE_NEGATIVE + k.fp * fpCost;
  const best = SWEEP.reduce((b, row) => (costOf(row.confusion) < costOf(b.confusion) ? row : b), SWEEP[0] ?? { threshold: 0, confusion: NEVER, precision: 0, recall: 0, cost: 0 });
  const bestCost = costOf(best.confusion);
  const now = costOf(c);
  const ratio = bestCost === 0 ? (now === 0 ? 1 : Infinity) : now / bestCost;
  const tone: Tone = ratio < 1.1 ? 'healthy' : ratio < 2 ? 'pressured' : 'critical';
  const clampCost = (v: number) => Math.min(COST_MAX * 1.05, v);
  const costPath = SWEEP.map((row, i) => `${i ? 'L' : 'M'}${CS.x(row.threshold).toFixed(1)} ${CS.y(clampCost(costOf(row.confusion))).toFixed(1)}`).join('');
  return (
    <StepLayout
      text={
        <>
          <p>
            Qual limiar usar? Depende do <strong>custo de cada erro</strong>, em reais:
          </p>
          <ul>
            <li>
              Fraude que passa (FN): o banco devolve o dinheiro. Em média,{' '}
              <strong>{reais(COST_FALSE_NEGATIVE)}</strong> por fraude.
            </li>
            <li>
              Cliente bloqueado à toa (FP): ligação na central, compra perdida, risco de cancelar o
              cartão. Digamos <strong>{reais(fpCost)}</strong>.
            </li>
          </ul>
          <Formula>prejuízo = FN × {reais(COST_FALSE_NEGATIVE)} + FP × {reais(fpCost)}</Formula>
          <p>
            Com esses números, o mais barato é o limiar <strong>{fmt(best.threshold)}</strong>, não o
            0,5 de costume. Mude o custo do bloqueio e veja o melhor limiar andar.
          </p>
          <Callout title="Métrica é decisão de negócio">
            <p>
              Não existe limiar certo em geral. Num exame de câncer, perder um caso custa muito mais que
              um alarme falso; num filtro de spam, é o contrário.
            </p>
          </Callout>
        </>
      }
      figure={histFigure('Acesas: as faixas bloqueadas com o limiar atual.', blockedHi)}
      lab={
        <div className="lab">
          <Plot
            s={CS}
            xd={XD}
            yd={[0, COST_MAX]}
            xTicks={[0, 0.25, 0.5, 0.75, 1]}
            yTicks={[0, 5000, 10000, 15000, 20000]}
            fmtX={(v) => fmt(v)}
            fmtY={(v) => `${v / 1000} mil`}
            xLabel="limiar"
            yLabel="prejuízo (R$)"
            label={`Prejuízo em reais para cada limiar; o mais barato é ${fmt(best.threshold)}`}
          >
            <clipPath id="cost-clip">
              <rect x={CS.x(0)} y={CS.y(COST_MAX)} width={CS.x(1) - CS.x(0)} height={CS.y(0) - CS.y(COST_MAX)} />
            </clipPath>
            <g clipPath="url(#cost-clip)">
              <path className="curve" d={costPath} />
            </g>
            <line className="probe" x1={CS.x(t)} x2={CS.x(t)} y1={CS.y(0)} y2={CS.y(COST_MAX)} />
            <circle className="pt hi tone-healthy" cx={CS.x(best.threshold)} cy={CS.y(bestCost)} r={4.5} />
            {now <= COST_MAX ? <circle className={`pt hi tone-${tone === 'healthy' ? 'healthy' : 'critical'}`} cx={CS.x(t)} cy={CS.y(now)} r={3.5} /> : null}
          </Plot>
          <div className="controls">
            <Slider label="limiar" value={t} min={0} max={1} step={0.01} onChange={setT} display={fmt(t)} />
            <Slider label="custo de um bloqueio à toa" value={fpCost} min={10} max={300} step={10} onChange={setFpCost} display={reais(fpCost)} />
          </div>
          <Matrix c={c} />
          <div className="readouts">
            <Readout label="prejuízo" value={reais(now)} tone={tone} hint={`mínimo ${reais(bestCost)}`} />
            <Readout label="precisão" value={c.tp + c.fp === 0 ? '—' : pct(c.tp / (c.tp + c.fp), 0)} />
            <Readout label="recall" value={pct(c.tp / FRAUD_COUNT, 0)} />
          </div>
          <div className="row">
            <button type="button" className="button primary" onClick={() => setT(best.threshold)}>
              Ir para o limiar mais barato ({fmt(best.threshold)})
            </button>
          </div>
        </div>
      }
    />
  );
}

export const lesson8: LessonDef = {
  id: 'metricas',
  title: 'Métricas de classificação',
  summary: 'Fraude no cartão: por que a acurácia engana, matriz de confusão, precisão, recall e o limiar que custa menos.',
  minutes: 12,
  steps: ['A acurácia mente', 'A matriz de confusão', 'Precisão e recall', 'O limiar que custa menos'],
  quiz: [
    {
      q: 'Num banco onde 2% das compras são fraude, um modelo tem 98% de acurácia. O que dá para concluir?',
      options: [
        'Que o modelo é ótimo',
        'Que ele pega 98% das fraudes',
        'Quase nada: dizer sempre “não é fraude” também dá 98%',
        'Que ele bloqueia 2% dos clientes à toa',
      ],
      answer: 2,
      why: 'Com classes desbalanceadas, a acurácia fica alta até para um modelo que não pega nenhuma fraude. Olhe recall e precisão.',
    },
    {
      q: 'O banco quer deixar passar o mínimo de fraudes, mesmo travando alguns clientes honestos. Que métrica ele quer alta?',
      options: ['Recall', 'Precisão', 'Acurácia', 'O número de VN'],
      answer: 0,
      why: 'Recall = VP / (VP + FN): das fraudes, quantas foram pegas. Deixar fraude passar é FN, que derruba o recall.',
    },
    {
      q: 'O que costuma acontecer ao baixar o limiar de 0,5 para 0,3?',
      options: [
        'Precisão e recall sobem juntos',
        'Nada muda na matriz de confusão',
        'Precisão e recall caem juntos',
        'O recall sobe e a precisão cai',
      ],
      answer: 3,
      why: 'Mais compras passam a ser bloqueadas: pega mais fraude (recall sobe), mas trava mais gente honesta (mais FP, precisão cai).',
    },
  ],
  python: python8,
  challenge: challenge8,
  Body,
};
