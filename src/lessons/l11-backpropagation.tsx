import { useEffect, useState } from 'react';
import { fmt } from '../data/apartments';
import {
  backward,
  forward,
  meanGrad,
  meanLoss,
  RIDE_FOCUS,
  RIDE_KIND,
  RIDE_NET,
  RIDE_X,
  RIDE_Y,
  rideInput,
  RIDES,
  rideTarget,
  sgdStep,
  type Backward,
  type Mlp,
  type Ride,
} from '../data/neural';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge11, python11 } from './py/l11';
import type { LessonDef } from './types';

const LR = 0.05;
const f2 = (v: number) => fmt(v, 2);
const f3 = (v: number) => fmt(v, 3);
const f4 = (v: number) => fmt(v, 4);
const brl = (v: number) => `R$ ${fmt(v, 2)}`;
const rideName = (r: Ride | undefined) => (r ? `${r.km} km ${r.peak ? 'pico' : 'fora'}` : '');
const rideLong = (r: Ride | undefined) => (r ? `${r.km} km, ${r.peak ? 'no pico' : 'fora do pico'}, ${brl(r.price)}` : '');

/* ------------------------------------------------------------------ o desenho da rede */

const IN_Y = [24, 134];
const BOX_H = 46;
const cy = (i: number) => (IN_Y[i] ?? 0) + BOX_H / 2;
const OUT = { x: 286, y: 74, w: 68, h: 56 };
const OUT_CY = OUT.y + OUT.h / 2;

interface Labels {
  /** Rótulo de cada fio entrada j → neurônio i, [i][j]. */
  w1: (string | null)[][];
  /** Rótulo de cada fio neurônio i → saída. */
  w2: (string | null)[];
  hidden: string[];
  out: string;
  outSub: string;
  /** Quais rótulos são gradientes (pintados de outra cor). */
  gradW1?: boolean;
  gradW2?: boolean;
  hot?: ('in' | 'hidden' | 'out')[];
}

const gradStyle = { fill: 'currentColor' } as const;

function NetDiagram({ x, labels, title }: { x: number[]; labels: Labels; title: string }) {
  const hot = new Set(labels.hot ?? []);
  const inName = ['km ÷ 10', 'pico'];
  return (
    <svg className="flow" viewBox="0 0 360 210" role="img" aria-label={title}>
      {[0, 1].map((i) =>
        [0, 1].map((j) => {
          const y1 = cy(j);
          const y2 = cy(i);
          const t = i === j ? 0.5 : 0.72;
          const lx = 80 + t * 68;
          const ly = y1 + t * (y2 - y1) - (i === j ? 5 : 0);
          const text = labels.w1[i]?.[j];
          return (
            <g key={`w1${i}${j}`}>
              <path className="wire" d={`M80 ${y1} L148 ${y2}`} />
              {text ? (
                <text
                  className={labels.gradW1 ? 'sub tone-text-pressured' : 'sub'}
                  style={labels.gradW1 ? gradStyle : undefined}
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                >
                  {text}
                </text>
              ) : null}
            </g>
          );
        }),
      )}
      {[0, 1].map((i) => {
        const text = labels.w2[i];
        return (
          <g key={`w2${i}`}>
            <path className="wire" d={`M230 ${cy(i)} L${OUT.x} ${OUT_CY}`} />
            {text ? (
              <text
                className={labels.gradW2 ? 'sub tone-text-pressured' : 'sub'}
                style={labels.gradW2 ? gradStyle : undefined}
                x={258}
                y={(cy(i) + OUT_CY) / 2 - 4}
                textAnchor="middle"
              >
                {text}
              </text>
            ) : null}
          </g>
        );
      })}
      {[0, 1].map((j) => (
        <g key={`in${j}`}>
          <rect className={hot.has('in') ? 'box hi' : 'box'} x={6} y={IN_Y[j]} width={74} height={BOX_H} rx={6} />
          <text x={43} y={(IN_Y[j] ?? 0) + 20} textAnchor="middle">
            {inName[j]}
          </text>
          <text className="sub" x={43} y={(IN_Y[j] ?? 0) + 36} textAnchor="middle">
            {f2(x[j] ?? 0)}
          </text>
        </g>
      ))}
      {[0, 1].map((i) => (
        <g key={`h${i}`}>
          <rect className={hot.has('hidden') ? 'box hi' : 'box'} x={148} y={IN_Y[i]} width={82} height={BOX_H} rx={6} />
          <text x={189} y={(IN_Y[i] ?? 0) + 20} textAnchor="middle">
            neurônio {i + 1}
          </text>
          <text className="sub" x={189} y={(IN_Y[i] ?? 0) + 36} textAnchor="middle">
            {labels.hidden[i]}
          </text>
        </g>
      ))}
      <rect className={hot.has('out') ? 'box hi' : 'box'} x={OUT.x} y={OUT.y} width={OUT.w} height={OUT.h} rx={6} />
      <text x={OUT.x + OUT.w / 2} y={OUT.y + 24} textAnchor="middle">
        {labels.out}
      </text>
      <text className="sub" x={OUT.x + OUT.w / 2} y={OUT.y + 42} textAnchor="middle">
        {labels.outSub}
      </text>
    </svg>
  );
}

const weightLabels = (net: Mlp) => ({
  w1: net.W1.map((r) => r.map(f2)),
  w2: net.w2.map(f2),
});

/* ------------------------------------------------------------------ os pesos que dá para mexer */

type WKey = 'w2_0' | 'w2_1' | 'W1_00' | 'b2';
const WEIGHTS: { key: WKey; label: string; name: string }[] = [
  { key: 'w2_0', label: 'neurônio 1 → preço', name: 'w2₁' },
  { key: 'w2_1', label: 'neurônio 2 → preço', name: 'w2₂' },
  { key: 'W1_00', label: 'km → neurônio 1', name: 'W1₁₁' },
  { key: 'b2', label: 'viés da saída', name: 'b2' },
];

function getW(n: Mlp, k: WKey): number {
  if (k === 'w2_0') return n.w2[0] ?? 0;
  if (k === 'w2_1') return n.w2[1] ?? 0;
  if (k === 'W1_00') return n.W1[0]?.[0] ?? 0;
  return n.b2;
}

function withW(n: Mlp, k: WKey, v: number): Mlp {
  if (k === 'w2_0') return { ...n, w2: [v, n.w2[1] ?? 0] };
  if (k === 'w2_1') return { ...n, w2: [n.w2[0] ?? 0, v] };
  if (k === 'W1_00') return { ...n, W1: n.W1.map((r, i) => (i === 0 ? [v, r[1] ?? 0] : r)) };
  return { ...n, b2: v };
}

/** A regra da cadeia escrita com os números do peso escolhido. */
function chain(k: WKey, b: Backward, x: number[]): { formula: string; numbers: string; grad: number } {
  const d = b.dZ2;
  if (k === 'b2') return { formula: '∂erro/∂b2 = 2(ŷ − y) · 1', numbers: `= ${f2(d)} · 1`, grad: b.grad.b2 };
  if (k === 'W1_00') {
    const on = (b.fwd.z1[0] ?? 0) > 0 ? 1 : 0;
    return {
      formula: '∂erro/∂W1₁₁ = 2(ŷ − y) · w2₁ · ReLU′(z₁) · x₁',
      numbers: `= ${f2(d)} · ${f2(RIDE_NET.w2[0] ?? 0)} · ${on} · ${f2(x[0] ?? 0)}`,
      grad: b.grad.W1[0]?.[0] ?? 0,
    };
  }
  const i = k === 'w2_0' ? 0 : 1;
  return {
    formula: `∂erro/∂w2${i === 0 ? '₁' : '₂'} = 2(ŷ − y) · h${i === 0 ? '₁' : '₂'}`,
    numbers: `= ${f2(d)} · ${f2(b.fwd.h[i] ?? 0)}`,
    grad: b.grad.w2[i] ?? 0,
  };
}

/* ------------------------------------------------------------------ o gráfico do treino */

const PX: [number, number] = [0, 16];
const PY: [number, number] = [0, 60];
const PS = makeScale(PX, PY);
const KMS = Array.from({ length: 33 }, (_, i) => i / 2);
const pricePath = (net: Mlp, peak: number) =>
  'M' +
  KMS.map((km) => {
    const p = Math.min(PY[1], Math.max(PY[0], 10 * forward(net, [km / 10, peak], RIDE_KIND).out));
    return `${PS.x(km).toFixed(1)} ${PS.y(p).toFixed(1)}`;
  }).join('L');
const START_LOSS = meanLoss(RIDE_NET, RIDE_X, RIDE_Y, RIDE_KIND);

/** Um passo de gradiente no lote inteiro, guardando o erro depois do passo. */
const advance = (t: { net: Mlp; losses: number[] }) => {
  const next = sgdStep(t.net, meanGrad(t.net, RIDE_X, RIDE_Y, RIDE_KIND), LR);
  return { net: next, losses: [...t.losses, meanLoss(next, RIDE_X, RIDE_Y, RIDE_KIND)] };
};

function Body({ step }: { step: number }) {
  const [idx, setIdx] = useState(RIDE_FOCUS);
  const [wkey, setWkey] = useState<WKey>('w2_0');
  const [delta, setDelta] = useState(0.05);
  const [stage, setStage] = useState(0);
  const [train, setTrain] = useState<{ net: Mlp; losses: number[] }>({ net: RIDE_NET, losses: [START_LOSS] });
  const [running, setRunning] = useState(0);
  const { net, losses } = train;

  const stepOnce = () => setTrain(advance);
  const reset = () => {
    setRunning(0);
    setTrain({ net: RIDE_NET, losses: [START_LOSS] });
  };

  useEffect(() => {
    if (running <= 0) return;
    const id = setTimeout(() => {
      setTrain(advance);
      setRunning((r) => r - 1);
    }, 40);
    return () => clearTimeout(id);
  }, [running]);

  const ride = RIDES[idx];
  const x = ride ? rideInput(ride) : [0, 0];
  const y = ride ? rideTarget(ride) : 0;
  const b = backward(RIDE_NET, x, y, RIDE_KIND);
  const f = b.fwd;

  const rideSlider = (
    <div className="controls">
      <Slider label="corrida" value={idx} min={0} max={RIDES.length - 1} step={1} onChange={(v) => { setIdx(v); setStage(0); }} display={rideName(ride)} />
    </div>
  );

  const priceFigure = (caption: string) => (
    <Bars
      label="As 12 corridas: fileira de trás fora do pico, da frente no pico"
      caption={caption}
      rows={2}
      cols={6}
      maxH={30}
      scale={2.3}
      heights={RIDES.map((r) => 2 + r.price * 0.55)}
      hi={[idx]}
      describe={(i) => rideLong(RIDES[i])}
    />
  );

  if (step === 0) {
    return (
      <StepLayout
        text={
          <>
            <p>
              Um app de corrida, tipo Uber ou 99, mostra o preço antes de você pedir. Ele depende da{' '}
              <strong>distância</strong> e do <strong>horário de pico</strong>, quando a tarifa dinâmica sobe:
              no pico, cada km fica mais caro. Não é uma reta só.
            </p>
            <p>
              Nossa rede tem 2 entradas (km ÷ 10 e pico, 0 ou 1), <strong>2 neurônios escondidos</strong> com
              ReLU e 1 saída sem ativação: o preço em dezenas de reais (2,41 = R$ 24,10).
            </p>
            <p>
              A <strong>passada para frente</strong> é só a conta da aula anterior, repetida: cada neurônio faz
              a soma ponderada e a ReLU; a saída faz a soma ponderada dos neurônios.
            </p>
            <Formula>z = W1·x + b1 → h = ReLU(z) → ŷ = w2·h + b2</Formula>
          </>
        }
        figure={priceFigure(`Altura = preço real. Aceso: a corrida de ${rideLong(ride)}.`)}
        lab={
          <div className="lab">
            <NetDiagram
              x={x}
              title={`Rede 2→2→1 na corrida de ${rideLong(ride)}: prevê ${brl(10 * f.out)}`}
              labels={{
                ...weightLabels(RIDE_NET),
                hidden: f.z1.map((z, i) => `z ${f2(z)} → h ${f2(f.h[i] ?? 0)}`),
                out: `ŷ ${f2(f.out)}`,
                outSub: brl(10 * f.out),
                hot: ['out'],
              }}
            />
            {rideSlider}
            <pre className="code-out">
              {f.z1
                .map(
                  (z, i) =>
                    `neurônio ${i + 1}: ${f2(RIDE_NET.W1[i]?.[0] ?? 0)}·${f2(x[0] ?? 0)} + ${f2(RIDE_NET.W1[i]?.[1] ?? 0)}·${f2(x[1] ?? 0)} ${(RIDE_NET.b1[i] ?? 0) < 0 ? '−' : '+'} ${f2(Math.abs(RIDE_NET.b1[i] ?? 0))} = ${f2(z)} → ReLU ${f2(f.h[i] ?? 0)}${z <= 0 ? '  (desligado)' : ''}`,
                )
                .join('\n')}
              {`\nsaída: ${f2(RIDE_NET.w2[0] ?? 0)}·${f2(f.h[0] ?? 0)} + ${f2(RIDE_NET.w2[1] ?? 0)}·${f2(f.h[1] ?? 0)} + ${f2(RIDE_NET.b2)} = ${f2(f.out)}`}
            </pre>
            <div className="readouts">
              <Readout label="a rede diz" value={brl(10 * f.out)} />
              <Readout label="preço real" value={brl(ride?.price ?? 0)} />
              <Readout label="diferença" value={brl(10 * (f.out - y))} tone={Math.abs(f.out - y) < 0.2 ? 'healthy' : 'pressured'} />
            </div>
            <p className="lab-note">Os pesos de partida foram escolhidos à mão para as contas ficarem legíveis.</p>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const c = chain(wkey, b, x);
    const moved = withW(RIDE_NET, wkey, getW(RIDE_NET, wkey) + delta);
    const after = (forward(moved, x, RIDE_KIND).out - y) ** 2;
    const guess = c.grad * delta;
    const better = after < b.loss;
    const signed4 = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${f4(Math.abs(v))}`;
    return (
      <StepLayout
        text={
          <>
            <p>
              Para esta corrida a rede errou. Medimos o erro como na aula 2: <strong>erro = (ŷ − y)²</strong>.
              Para melhorar, a pergunta é, peso a peso: <strong>quanto o erro muda se eu mexer neste peso?</strong>{' '}
              Essa é a derivada, o gradiente do peso.
            </p>
            <p>
              O peso não mexe no erro direto: mexe numa soma, que mexe na saída, que mexe no erro. A{' '}
              <strong>regra da cadeia</strong> diz que basta multiplicar os efeitos de cada elo:
            </p>
            <Formula>∂erro/∂w2₁ = ∂erro/∂ŷ · ∂ŷ/∂w2₁ = 2(ŷ − y) · h₁</Formula>
            <p>
              Gradiente negativo: aumentar o peso diminui o erro. Teste no laboratório: mexa um pouco e compare o
              erro de verdade com a previsão do gradiente. Quanto menor a mexida, mais elas batem.
            </p>
          </>
        }
        figure={priceFigure(`Corrida de ${rideLong(ride)}: a rede diz ${brl(10 * f.out)}.`)}
        lab={
          <div className="lab">
            <div className="segmented small" role="tablist" aria-label="Peso">
              {WEIGHTS.map((wt) => (
                <button key={wt.key} type="button" role="tab" aria-selected={wkey === wt.key} onClick={() => setWkey(wt.key)}>
                  {wt.label}
                </button>
              ))}
            </div>
            <Formula>
              {c.formula}
              <br />
              {c.numbers} = {f4(c.grad)}
            </Formula>
            <div className="controls">
              <Slider label="mexer" value={delta} min={-0.5} max={0.5} step={0.01} onChange={setDelta} display={`${delta >= 0 ? '+' : '−'}${f2(Math.abs(delta))}`} />
            </div>
            {rideSlider}
            <div className="readouts">
              <Readout label="erro antes" value={f4(b.loss)} />
              <Readout label="o erro mudou" value={signed4(after - b.loss)} tone={delta === 0 ? 'ok' : better ? 'healthy' : 'critical'} hint={`peso ${f2(getW(RIDE_NET, wkey))} → ${f2(getW(moved, wkey))}`} />
              <Readout label="o gradiente previa" value={signed4(guess)} hint="gradiente · mexida" />
            </div>
            <p className="lab-note">
              Na corrida de 2 km fora do pico o neurônio 2 está desligado (ReLU = 0): mexer no peso dele não muda
              nada, e o gradiente é 0.
            </p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const show = (k: number) => stage >= k;
    const g = b.grad;
    const fmtG = (v: number) => `∂ ${f3(v)}`;
    const notes = [
      'Comece pela saída: clique em “Voltar uma camada”.',
      `Saída: ∂erro/∂ŷ = 2(ŷ − y) = 2·(${f2(f.out)} − ${f2(y)}) = ${f3(b.dZ2)}.`,
      `Pesos da saída: ∂/∂w2 = ∂erro/∂ŷ · h = ${f3(g.w2[0] ?? 0)} e ${f3(g.w2[1] ?? 0)}. A culpa que chega em cada neurônio: ∂erro/∂ŷ · w2 = ${f3(b.dH[0] ?? 0)} e ${f3(b.dH[1] ?? 0)}.`,
      `Pela ReLU: passa inteira se o neurônio estava ligado, vira 0 se estava desligado → ${f3(b.dZ1[0] ?? 0)} e ${f3(b.dZ1[1] ?? 0)}.`,
      `Primeira camada: ∂/∂W1 = culpa do neurônio · entrada. Pronto: os 9 gradientes, com uma passada só de volta.`,
    ];
    const rows: { name: string; w: number; v: number; at: number }[] = [
      { name: 'b2 (viés da saída)', w: RIDE_NET.b2, v: g.b2, at: 2 },
      { name: 'w2₁ (neurônio 1 → preço)', w: RIDE_NET.w2[0] ?? 0, v: g.w2[0] ?? 0, at: 2 },
      { name: 'w2₂ (neurônio 2 → preço)', w: RIDE_NET.w2[1] ?? 0, v: g.w2[1] ?? 0, at: 2 },
      { name: 'b1₁ (viés do neurônio 1)', w: RIDE_NET.b1[0] ?? 0, v: g.b1[0] ?? 0, at: 4 },
      { name: 'b1₂ (viés do neurônio 2)', w: RIDE_NET.b1[1] ?? 0, v: g.b1[1] ?? 0, at: 4 },
      { name: 'W1₁₁ (km → neurônio 1)', w: RIDE_NET.W1[0]?.[0] ?? 0, v: g.W1[0]?.[0] ?? 0, at: 4 },
      { name: 'W1₁₂ (pico → neurônio 1)', w: RIDE_NET.W1[0]?.[1] ?? 0, v: g.W1[0]?.[1] ?? 0, at: 4 },
      { name: 'W1₂₁ (km → neurônio 2)', w: RIDE_NET.W1[1]?.[0] ?? 0, v: g.W1[1]?.[0] ?? 0, at: 4 },
      { name: 'W1₂₂ (pico → neurônio 2)', w: RIDE_NET.W1[1]?.[1] ?? 0, v: g.W1[1]?.[1] ?? 0, at: 4 },
    ];
    const hot: ('in' | 'hidden' | 'out')[] = stage === 0 ? [] : stage === 1 ? ['out'] : stage <= 3 ? ['hidden'] : ['in'];
    return (
      <StepLayout
        text={
          <>
            <p>
              Uma rede de verdade tem milhões de pesos; mexer em um por vez seria impossível. O{' '}
              <strong>backpropagation</strong> calcula todos os gradientes numa passada só, de trás para frente.
            </p>
            <ol>
              <li>Na saída: quanto o erro muda com ŷ.</li>
              <li>Nos pesos da saída e na “culpa” que chega a cada neurônio escondido (pelo peso dele).</li>
              <li>Pela ReLU: neurônio desligado não recebe culpa.</li>
              <li>Nos pesos da primeira camada: a culpa do neurônio vezes a entrada.</li>
            </ol>
            <p>
              Cada camada reaproveita a conta da camada de cima: é a regra da cadeia organizada. Confira que os
              números batem com o passo anterior e com o Python (que ainda testa tudo por diferença finita).
            </p>
          </>
        }
        figure={priceFigure(`Corrida de ${rideLong(ride)}. Etapa ${stage} de 4 do caminho de volta.`)}
        lab={
          <div className="lab">
            <NetDiagram
              x={x}
              title={`Backpropagation na corrida de ${rideLong(ride)}, etapa ${stage} de 4`}
              labels={{
                w1: show(4) ? g.W1.map((r) => r.map(fmtG)) : weightLabels(RIDE_NET).w1,
                w2: show(2) ? g.w2.map(fmtG) : weightLabels(RIDE_NET).w2,
                gradW1: show(4),
                gradW2: show(2),
                hidden: [0, 1].map((i) =>
                  show(3) ? `∂z ${f3(b.dZ1[i] ?? 0)}${(f.z1[i] ?? 0) <= 0 ? ' (off)' : ''}` : show(2) ? `∂h ${f3(b.dH[i] ?? 0)}` : `h ${f2(f.h[i] ?? 0)}`,
                ),
                out: `ŷ ${f2(f.out)}`,
                outSub: show(1) ? `∂ŷ ${f3(b.dZ2)}` : `y ${f2(y)}`,
                hot,
              }}
            />
            <div className="row">
              <button type="button" className="button primary" disabled={stage >= 4} onClick={() => setStage((s) => Math.min(4, s + 1))}>
                Voltar uma camada
              </button>
              <button type="button" className="button" onClick={() => setStage(0)}>
                Recomeçar
              </button>
            </div>
            <p className="lab-note">{notes[stage]}</p>
            {rideSlider}
            <table className="data-table">
              <thead>
                <tr>
                  <th>peso</th>
                  <th>valor</th>
                  <th className="label-col">gradiente</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  return (
                    <tr key={r.name} className={stage === r.at ? 'active' : undefined}>
                      <td>{r.name}</td>
                      <td className="num">{f2(r.w)}</td>
                      <td className="num label-col">{show(r.at) ? f4(r.v) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        }
      />
    );
  }

  const iter = losses.length - 1;
  const L = losses[iter] ?? START_LOSS;
  const prev = losses[iter - 1];
  const errs = RIDES.map((r) => 10 * forward(net, rideInput(r), RIDE_KIND).out - r.price);
  const worst = errs.reduce((k, e, i) => (Math.abs(e) > Math.abs(errs[k] ?? 0) ? i : k), 0);
  const dropTone: Tone = prev === undefined ? 'ok' : L < prev ? 'healthy' : 'critical';
  return (
    <StepLayout
      text={
        <>
          <p>
            Com os gradientes na mão, o resto é a aula 3: cada peso anda um passo <strong>contra</strong> o
            próprio gradiente.
          </p>
          <Formula>peso ← peso − η · gradiente (η = {fmt(LR, 2)})</Formula>
          <p>
            Para não seguir uma corrida só, usamos a <strong>média dos gradientes das 12 corridas</strong>. Um
            passo e o erro médio cai. Repita: passada para frente, erro, backprop, passo. Isso é{' '}
            <strong>treinar</strong> uma rede neural.
          </p>
          <Callout title="Por que funciona">
            <p>
              Ninguém mandou a rede “cobrar mais por km no pico”. Ela descobriu sozinha: um neurônio passa a
              ligar só no pico e soma o extra da tarifa dinâmica.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label="O erro de cada corrida: fileira de trás fora do pico, da frente no pico"
          caption={`Altura = erro em R$ no passo ${iter}. Aceso: o maior erro.`}
          rows={2}
          cols={6}
          maxH={30}
          scale={2.3}
          heights={errs.map((e) => 1.5 + Math.min(28, Math.abs(e) * 2.2))}
          hi={[worst]}
          describe={(i) => `${rideLong(RIDES[i])} · a rede diz ${brl((RIDES[i]?.price ?? 0) + (errs[i] ?? 0))}`}
        />
      }
      lab={
        <div className="lab">
          <Plot
            s={PS}
            xd={PX}
            yd={PY}
            xTicks={[0, 2, 4, 6, 8, 10, 12, 14, 16]}
            yTicks={[0, 20, 40, 60]}
            xLabel="distância (km)"
            yLabel="preço (R$)"
            label={`Preço previsto pela rede no passo ${iter}; erro típico ${brl(10 * Math.sqrt(L))}`}
          >
            <path className="curve" d={pricePath(net, 1)} />
            <path className="curve ghost-line" d={pricePath(net, 0)} />
            {RIDES.map((r, i) => (
              <circle key={i} className={r.peak ? 'pt hi' : 'pt'} cx={PS.x(r.km)} cy={PS.y(r.price)} r={3.6} />
            ))}
          </Plot>
          <div className="row">
            <button type="button" className="button primary" onClick={stepOnce} disabled={running > 0}>
              Dar um passo
            </button>
            <button type="button" className="button" onClick={() => setRunning(50)} disabled={running > 0}>
              Rodar 50 passos
            </button>
            <button type="button" className="button" onClick={reset}>
              Reiniciar
            </button>
          </div>
          <div className="readouts">
            <Readout label="passo" value={String(iter)} />
            <Readout label="erro médio" value={f4(L)} tone={dropTone} hint={prev === undefined ? 'antes de treinar' : `antes ${f4(prev)}`} />
            <Readout label="erro típico" value={brl(10 * Math.sqrt(L))} hint="por corrida" />
          </div>
          <p className="lab-note">Linha cheia e pontos escuros: pico. Tracejada e pontos claros: fora do pico.</p>
        </div>
      }
    />
  );
}

export const lesson11: LessonDef = {
  id: 'backpropagation',
  title: 'Backpropagation',
  summary: 'O preço de uma corrida por app: passada para frente, regra da cadeia e o erro voltando camada a camada.',
  minutes: 12,
  steps: ['Passada para frente', 'Erro e regra da cadeia', 'A culpa volta', 'Um passo: treinar'],
  quiz: [
    {
      q: 'O gradiente de um peso deu −0,19. O que acontece com o erro se você aumentar esse peso um pouquinho?',
      options: [
        'Aumenta',
        'Diminui',
        'Fica igual',
        'Depende só do viés',
      ],
      answer: 1,
      why: 'O gradiente é quanto o erro muda por unidade de peso. Negativo: subir o peso faz o erro cair (por isso o passo é peso − η·gradiente).',
    },
    {
      q: 'Na corrida de 2 km fora do pico, o neurônio 2 está desligado (ReLU deu 0). Qual é o gradiente dos pesos que chegam nele?',
      options: [
        'O mesmo dos outros neurônios',
        'Infinito',
        'Zero: a culpa não passa por um neurônio desligado',
        'Igual ao erro',
      ],
      answer: 2,
      why: 'A inclinação da ReLU para z < 0 é zero; na regra da cadeia, multiplicar por zero zera todo o caminho até esses pesos.',
    },
    {
      q: 'O que o backpropagation faz, exatamente?',
      options: [
        'Escolhe a melhor arquitetura da rede',
        'Calcula o gradiente de todos os pesos de uma vez, da saída para a entrada, com a regra da cadeia',
        'Atualiza os pesos sem usar gradiente',
        'Troca a ReLU pela sigmoide',
      ],
      answer: 1,
      why: 'O backprop só calcula os gradientes. Quem usa esses gradientes para mudar os pesos é o gradiente descendente.',
    },
  ],
  python: python11,
  challenge: challenge11,
  Body,
};
