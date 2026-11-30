import { useEffect, useState } from 'react';
import { BEST_SCALED, fmt, gradW, lossW } from '../data/apartments';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge3, python3 } from './py/l3';
import type { LessonDef } from './types';

const WD: [number, number] = [-0.3, 2.1];
const LD: [number, number] = [0, 1];
const S = makeScale(WD, LD);
const W_STAR = BEST_SCALED.w;
const START = 0.1;

/** A curva do erro, amostrada para desenhar e para a figura. */
const CURVE = Array.from({ length: 121 }, (_, i) => WD[0] + ((WD[1] - WD[0]) * i) / 120);
const SAMPLES = 13;
const SAMPLE_W = Array.from({ length: SAMPLES }, (_, i) => WD[0] + ((WD[1] - WD[0]) * i) / (SAMPLES - 1));
const SAMPLE_H = SAMPLE_W.map((w) => 1.5 + 30 * Math.min(1, lossW(w)));
const SAMPLE_MIN = SAMPLE_W.reduce((k, w, i) => (lossW(w) < lossW(SAMPLE_W[k] ?? 0) ? i : k), 0);
const nearestSample = (w: number) =>
  w < WD[0] - 0.1 || w > WD[1] + 0.1
    ? null
    : SAMPLE_W.reduce((k, s, i) => (Math.abs(s - w) < Math.abs((SAMPLE_W[k] ?? 0) - w) ? i : k), 0);

const clampW = (w: number) => Math.min(WD[1], Math.max(WD[0], w));
const curvePath = 'M' + CURVE.map((w) => `${S.x(w).toFixed(1)} ${S.y(Math.min(LD[1] * 1.2, lossW(w))).toFixed(1)}`).join('L');

function Body({ step }: { step: number }) {
  const [w, setW] = useState(START);
  const [lr, setLr] = useState(0.5);
  const [trail, setTrail] = useState<number[]>([START]);
  const [running, setRunning] = useState(0);

  const g = gradW(w);
  const L = lossW(w);
  const iter = trail.length - 1;
  const escaped = !Number.isFinite(w) || Math.abs(w - W_STAR) > 50;

  const stepOnce = () => {
    const next = w - lr * gradW(w);
    setW(next);
    setTrail((t) => [...t, next]);
  };
  const reset = (to = START) => {
    setRunning(0);
    setW(to);
    setTrail([to]);
  };

  useEffect(() => {
    if (running <= 0) return;
    if (escaped) {
      setRunning(0);
      return;
    }
    const id = setTimeout(() => {
      stepOnce();
      setRunning((r) => r - 1);
    }, 140);
    return () => clearTimeout(id);
    // stepOnce lê lr pelo fechamento desta renderização
  }, [running, w]); // eslint-disable-line react-hooks/exhaustive-deps

  let status: { tone: Tone; text: string };
  const prev = trail.length > 1 ? lossW(trail[trail.length - 2] ?? START) : Infinity;
  if (escaped || (iter > 0 && L > prev * 1.0001)) status = { tone: 'critical', text: 'Divergindo: cada passo piora o erro.' };
  else if (Math.abs(w - W_STAR) < 0.005) {
    const at = trail.findIndex((t) => Math.abs(t - W_STAR) < 0.005);
    status = { tone: 'healthy', text: at === 0 ? 'Já está no fundo.' : `Convergiu em ${at} ${at === 1 ? 'passo' : 'passos'}.` };
  }
  else if (iter >= 10) status = { tone: 'pressured', text: 'Ainda descendo… devagar.' };
  else status = { tone: 'ok', text: iter === 0 ? 'Pronto para começar.' : 'Descendo.' };

  const mark = escaped ? null : nearestSample(w);
  const figure = (caption: string) => (
    <Bars
      label="A curva do erro, em blocos: um bloco para cada valor de w"
      caption={caption}
      rows={1}
      cols={SAMPLES}
      maxH={32}
      scale={1.95}
      heights={SAMPLE_H}
      hi={[SAMPLE_MIN]}
      mark={mark}
      describe={(i) => `w ${fmt(SAMPLE_W[i] ?? 0)} · erro ${fmt(lossW(SAMPLE_W[i] ?? 0), 3)}`}
    />
  );

  const curve = (opts: { tangent?: boolean; trail?: boolean; drag?: boolean }) => {
    const px = S.x(clampW(w));
    const py = S.y(Math.min(LD[1] * 1.2, L));
    const dx = 0.35;
    return (
      <Plot
        s={S}
        xd={WD}
        yd={LD}
        xTicks={[0, 0.5, 1, 1.5, 2]}
        yTicks={[0, 0.25, 0.5, 0.75, 1]}
        fmtX={(v) => fmt(v, 1)}
        fmtY={(v) => fmt(v, 2)}
        xLabel="w"
        yLabel="erro (EQM)"
        label={`Curva do erro em função de w; ponto atual em w ${fmt(w)}`}
        {...(opts.drag ? { onPointer: (p: number) => reset(clampW(S.ix(p))) } : {})}
      >
        <clipPath id="gd-clip">
          <rect x={S.x(WD[0])} y={S.y(LD[1])} width={S.x(WD[1]) - S.x(WD[0])} height={S.y(LD[0]) - S.y(LD[1])} />
        </clipPath>
        <g clipPath="url(#gd-clip)">
          <path className="curve" d={curvePath} />
          <line className="ghost-line" x1={S.x(W_STAR)} x2={S.x(W_STAR)} y1={S.y(0)} y2={S.y(LD[1])} />
          {opts.tangent && !escaped ? (
            <line
              className="tangent"
              x1={S.x(w - dx)}
              y1={S.y(L - g * dx)}
              x2={S.x(w + dx)}
              y2={S.y(L + g * dx)}
            />
          ) : null}
          {opts.trail
            ? trail.slice(0, -1).map((tw, i) => {
                const nw = trail[i + 1] ?? tw;
                return (
                  <g key={i}>
                    <line className="hop" x1={S.x(tw)} y1={S.y(lossW(tw))} x2={S.x(nw)} y2={S.y(lossW(nw))} />
                    <circle className="pt dim" cx={S.x(tw)} cy={S.y(lossW(tw))} r={2.4} />
                  </g>
                );
              })
            : null}
        </g>
        {opts.tangent && !escaped && Math.abs(g) > 0.002 ? (
          <g className="dir">
            <line x1={px} y1={S.y(0) - 10} x2={px + (g > 0 ? -34 : 34)} y2={S.y(0) - 10} />
            <path d={g > 0 ? `M${px - 28} ${S.y(0) - 14} L${px - 34} ${S.y(0) - 10} L${px - 28} ${S.y(0) - 6}` : `M${px + 28} ${S.y(0) - 14} L${px + 34} ${S.y(0) - 10} L${px + 28} ${S.y(0) - 6}`} />
          </g>
        ) : null}
        {!escaped ? <circle className={`pt hi tone-${status.tone}`} cx={px} cy={py} r={5} /> : null}
      </Plot>
    );
  };

  const readouts = (
    <div className="readouts">
      <Readout label="w" value={escaped ? '∞' : fmt(w, 3)} />
      <Readout label="erro" value={escaped ? '∞' : fmt(L, 4)} tone={status.tone} />
      <Readout label="gradiente" value={escaped ? '—' : fmt(g, 3)} />
    </div>
  );

  if (step === 0) {
    return (
      <StepLayout
        text={
          <>
            <p>
              Para enxergar o treino, vamos travar b no melhor valor e olhar só para o peso w. Para
              cada w possível existe um erro. Juntando todos, temos uma curva: a{' '}
              <strong>paisagem do erro</strong>.
            </p>
            <p>
              Treinar é achar <strong>o ponto mais baixo</strong> dessa curva (a linha tracejada). Os
              blocos da figura são a mesma curva vista de lado; o bloco aceso é o fundo.
            </p>
            <Callout title="Mudamos as unidades">
              <p>
                Aqui a área está em centenas de m² (0,65 = 65 m²) e o preço em R$ milhões. Com números
                nessa escala o treino fica bem comportado. Ajustar a escala das features é um passo
                comum em ML, chamado <em>normalização</em>.
              </p>
            </Callout>
            <p className="muted">Arraste no gráfico ou use o controle para passear pela curva.</p>
          </>
        }
        figure={figure('Cada bloco é o erro para um valor de w; o ponto é o seu w.')}
        lab={
          <div className="lab">
            {curve({ drag: true })}
            <div className="controls">
              <Slider label="w" value={clampW(w)} min={WD[0]} max={WD[1]} step={0.01} onChange={(v) => reset(v)} display={fmt(w, 2)} />
            </div>
            {readouts}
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
              Imagine descer uma montanha no escuro. Você não vê o vale, mas sente{' '}
              <strong>para que lado o chão inclina</strong> sob os seus pés.
            </p>
            <p>
              Essa inclinação é o <strong>gradiente</strong> (a derivada do erro em relação a w). No
              gráfico, é a reta que só encosta na curva.
            </p>
            <Formula>gradiente = 2 · média( x · (w·x + b − y) )</Formula>
            <ul>
              <li>Gradiente positivo: o erro sobe para a direita, então diminua w.</li>
              <li>Gradiente negativo: o erro sobe para a esquerda, então aumente w.</li>
              <li>Gradiente perto de zero: você chegou ao fundo.</li>
            </ul>
            <p className="muted">A seta embaixo mostra para onde andar. Mova w e veja ela virar.</p>
          </>
        }
        figure={figure('O ponto acompanha o seu w.')}
        lab={
          <div className="lab">
            {curve({ tangent: true, drag: true })}
            <div className="controls">
              <Slider label="w" value={clampW(w)} min={WD[0]} max={WD[1]} step={0.01} onChange={(v) => reset(v)} display={fmt(w, 2)} />
            </div>
            {readouts}
          </div>
        }
      />
    );
  }

  const controls = (
    <div className="row">
      <button type="button" className="button primary" onClick={stepOnce} disabled={running > 0 || escaped}>
        Dar um passo
      </button>
      <button type="button" className="button" onClick={() => setRunning(20)} disabled={running > 0 || escaped}>
        Rodar 20 passos
      </button>
      <button type="button" className="button" onClick={() => reset()}>
        Reiniciar
      </button>
    </div>
  );

  if (step === 2) {
    return (
      <StepLayout
        text={
          <>
            <p>
              O <strong>gradiente descendente</strong> repete uma regra simples: dê um passo{' '}
              <strong>contra</strong> o gradiente.
            </p>
            <Formula>w ← w − η · gradiente</Formula>
            <p>
              η (eta) é a <strong>taxa de aprendizado</strong>: o tamanho do passo. Cada repetição é
              uma <em>iteração</em>. Perto do fundo o gradiente encolhe, então os passos encolhem
              sozinhos.
            </p>
            <p>
              É assim que quase todo modelo moderno treina, inclusive redes neurais com bilhões de
              pesos: o mesmo passo, em muitas dimensões de uma vez.
            </p>
          </>
        }
        figure={figure(`Iteração ${iter}`)}
        lab={
          <div className="lab">
            {curve({ trail: true, tangent: true })}
            {controls}
            {readouts}
            <p className={`lab-note tone-text-${status.tone}`}>
              <span className="num">η = {fmt(lr, 2)} · iteração {iter}</span> · {status.text}
            </p>
          </div>
        }
      />
    );
  }

  return (
    <StepLayout
      text={
        <>
          <p>
            A taxa de aprendizado é o primeiro <strong>hiperparâmetro</strong> que você vai ajustar na
            vida: um número que não é aprendido, você escolhe.
          </p>
          <ul>
            <li>
              <strong>η pequeno</strong>: passos minúsculos. Chega, mas demora muito.
            </li>
            <li>
              <strong>η bom</strong>: desce rápido e assenta no fundo.
            </li>
            <li>
              <strong>η grande</strong>: os passos passam do fundo e quicam de um lado ao outro. Grande
              demais, cada passo cai mais alto que o anterior e o treino <strong>diverge</strong>.
            </li>
          </ul>
          <p className="muted">Teste os três atalhos e depois procure o η que converge em menos passos.</p>
        </>
      }
      figure={figure(`η = ${fmt(lr, 2)} · iteração ${iter}`)}
      lab={
        <div className="lab">
          {curve({ trail: true })}
          <div className="controls">
            <Slider
              label="η"
              value={lr}
              min={0.05}
              max={2}
              step={0.05}
              onChange={(v) => {
                setLr(v);
                reset();
              }}
              display={fmt(lr, 2)}
            />
          </div>
          <div className="row">
            {[
              { v: 0.1, t: 'Pequeno' },
              { v: 0.6, t: 'Bom' },
              { v: 1.9, t: 'Grande demais' },
            ].map((p) => (
              <button
                key={p.v}
                type="button"
                className={lr === p.v ? 'button primary' : 'button'}
                onClick={() => {
                  setLr(p.v);
                  reset();
                }}
              >
                {p.t}
              </button>
            ))}
          </div>
          {controls}
          <p className={`lab-note tone-text-${status.tone}`}>
            <span className="num">iteração {iter}</span> · {status.text}
          </p>
        </div>
      }
    />
  );
}

export const lesson3: LessonDef = {
  id: 'gradiente-descendente',
  title: 'Gradiente descendente',
  summary: 'Como um modelo aprende: descer a curva do erro em passos, com a taxa de aprendizado.',
  minutes: 10,
  steps: ['A paisagem do erro', 'A inclinação', 'Passo a passo', 'Taxa de aprendizado'],
  quiz: [
    {
      q: 'Se o gradiente em w é positivo, para onde o gradiente descendente move w?',
      options: [
        'Aumenta w',
        'Mantém w',
        'Inverte o sinal de w',
        'Diminui w',
      ],
      answer: 3,
      why: 'O passo é w − η·gradiente: gradiente positivo faz w diminuir, descendo a curva.',
    },
    {
      q: 'O que acontece com uma taxa de aprendizado grande demais?',
      options: [
        'O treino converge mais rápido, sempre',
        'O modelo vira uma reta',
        'Os passos passam do fundo e o erro pode crescer: diverge',
        'Nada muda',
      ],
      answer: 2,
      why: 'Passos grandes pulam o mínimo; se cada salto cai mais alto, o erro explode.',
    },
    {
      q: 'A taxa de aprendizado é…',
      options: [
        'Um parâmetro aprendido, como w',
        'Um hiperparâmetro escolhido por você',
        'O erro do modelo',
        'O gradiente',
      ],
      answer: 1,
      why: 'w e b são aprendidos; η é um hiperparâmetro: você define antes de treinar.',
    },
  ],
  python: python3,
  challenge: challenge3,
  Body,
};
