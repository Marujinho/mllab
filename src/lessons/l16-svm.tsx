import { useState, type ReactNode } from 'react';
import {
  C_STEPS,
  GAMMAS,
  HARD_C,
  KERNEL_C,
  OUTLIER,
  REVIEWS,
  SCHEDULED,
  accuracy,
  clipLine,
  contour,
  decision,
  fmtC,
  fmtMin,
  fmtRating,
  levelLine,
  linearKernel,
  manualLine,
  marginMinutes,
  rbfKernel,
  slopeForm,
  supportIdx,
  svmSlack,
  trainSvm,
  type Line,
  type Review,
  type Segment,
  type Svm,
} from '../data/svm';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Scale, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge16, python16 } from './py/l16';
import type { LessonDef } from './types';

const XD: [number, number] = [0, 40];
const YD: [number, number] = [2.8, 5.2];
const S = makeScale(XD, YD);
const SXD: [number, number] = [-30, 35];
const SS = makeScale(SXD, YD);

const HARD = trainSvm(REVIEWS, HARD_C);
const HARD_SV = supportIdx(HARD);
const BEST = slopeForm(levelLine(HARD, 0) ?? { a: 0, c: 1, d: 3 }) ?? { slope: 0, height: 3 };
const BEST_SLACK = svmSlack(HARD);
const yf = (m: Svm, p: Review) => (p.positive ? 1 : -1) * decision(m, [p.delay, p.rating]);

// Passo 2: tirar uma avaliação longe da reta (não muda nada) ou um vetor de suporte (muda).
const FAR_IDX = REVIEWS.reduce((k, p, i) => (yf(HARD, p) > yf(HARD, REVIEWS[k] ?? p) ? i : k), 0);
const NEAR_IDX = HARD_SV[0] ?? 0;
const without = (i: number) => trainSvm(REVIEWS.filter((_, k) => k !== i), HARD_C, linearKernel, HARD.scaler);
const REMOVED: Record<'none' | 'far' | 'near', { idx: number | null; m: Svm }> = {
  none: { idx: null, m: HARD },
  far: { idx: FAR_IDX, m: without(FAR_IDX) },
  near: { idx: NEAR_IDX, m: without(NEAR_IDX) },
};

// Passo 3: as mesmas avaliações mais uma fora da curva, para cada C.
const WITH = [...REVIEWS, OUTLIER];
const OUT_IDX = WITH.length - 1;
const C_MODELS = C_STEPS.map((C) => trainSvm(WITH, C));
const C_WIDTH = C_MODELS.map((m) => marginMinutes(m) ?? 0);
const C_START = C_STEPS.indexOf(1);

// Passo 4: pedidos agendados, reta × kernel RBF.
const SCHED_LIN = trainSvm(SCHEDULED, KERNEL_C);
const SCHED_RBF = GAMMAS.map((g) => trainSvm(SCHEDULED, KERNEL_C, rbfKernel(g)));
const RBF_SEGS = SCHED_RBF.map((m) => contour((x, y) => decision(m, [x, y]), SXD, YD));
const KINDS = ['reta', ...GAMMAS.map((g) => `RBF γ ${fmtC(g)}`)];

const num = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
const pct = (v: number) => `${Math.round(v * 100)}%`;
const describe = (rows: Review[], i: number, extra = '') => {
  const p = rows[i];
  return p
    ? `avaliação ${i + 1} · ${num(p.delay, 0)} min · entregador ${fmtRating(p.rating)} · ${p.positive ? 'positiva' : 'negativa'}${extra}`
    : '';
};

function Seg({ seg, s, className }: { seg: Segment | null; s: Scale; className: string }) {
  return seg ? <line className={className} x1={s.x(seg[0])} y1={s.y(seg[1])} x2={s.x(seg[2])} y2={s.y(seg[3])} /> : null;
}

const lineIn = (l: Line | null, xd: [number, number]) => (l ? clipLine(l, xd, YD) : null);

/** As três retas de um SVM linear: a fronteira (f = 0) e as bordas da faixa (f = ±1). */
function Band({ m, s = S, xd = XD }: { m: Svm; s?: Scale; xd?: [number, number] }) {
  return (
    <>
      <Seg seg={lineIn(levelLine(m, -1), xd)} s={s} className="ghost-line" />
      <Seg seg={lineIn(levelLine(m, 1), xd)} s={s} className="ghost-line" />
      <Seg seg={lineIn(levelLine(m, 0), xd)} s={s} className="fit-line" />
    </>
  );
}

function Dots({ rows, s = S, rings = [], hidden = null }: { rows: Review[]; s?: Scale; rings?: number[]; hidden?: number | null }) {
  return (
    <>
      {rows.map((p, i) =>
        i === hidden ? (
          <circle key={i} className="pt dim" cx={s.x(p.delay)} cy={s.y(p.rating)} r={3} />
        ) : (
          <circle key={i} className={`pt hi tone-${p.positive ? 'healthy' : 'critical'}`} cx={s.x(p.delay)} cy={s.y(p.rating)} r={3.6} />
        ),
      )}
      {rings.map((i) => {
        const p = rows[i];
        return p && i !== hidden ? <circle key={`r${i}`} className="dir" cx={s.x(p.delay)} cy={s.y(p.rating)} r={7} /> : null;
      })}
    </>
  );
}

function ReviewPlot({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Plot
      s={S}
      xd={XD}
      yd={YD}
      xTicks={[0, 10, 20, 30, 40]}
      yTicks={[3, 3.5, 4, 4.5, 5]}
      fmtY={fmtRating}
      xLabel="atraso (min)"
      yLabel="nota do entregador"
      label={label}
    >
      {children}
    </Plot>
  );
}

function Body({ step }: { step: number }) {
  const [slope, setSlope] = useState(0.04);
  const [height, setHeight] = useState(3.25);
  const [removed, setRemoved] = useState<'none' | 'far' | 'near'>('none');
  const [cIdx, setCIdx] = useState(C_START);
  const [kind, setKind] = useState(2);

  if (step === 0) {
    const ml = manualLine(REVIEWS, slope, height);
    const ratio = BEST_SLACK > 0 ? ml.slack / BEST_SLACK : 0;
    const tone: Tone = ml.errors > 0 ? 'critical' : ratio > 0.97 ? 'healthy' : 'pressured';
    const off = ml.slack * ml.norm;
    return (
      <StepLayout
        text={
          <>
            <p>
              Um app de entrega (dados simulados, como os de um app tipo iFood) quer prever se a próxima{' '}
              <strong>avaliação do restaurante</strong> vai ser positiva ou negativa, para agir antes da
              estrelinha. Temos {REVIEWS.length} avaliações com os <strong>minutos de atraso</strong> e a{' '}
              <strong>nota do entregador</strong>.
            </p>
            <p>
              Uma reta separa as verdes das vermelhas. Mas veja: <strong>muitas retas separam</strong>, todas
              com zero erro. Qual escolher? A regressão logística da aula 06 escolhe pela probabilidade,
              olhando todos os pontos. O <strong>SVM</strong> (máquina de vetores de suporte) escolhe a reta
              com a maior <strong>folga</strong>: a maior distância até a avaliação mais perto.
            </p>
            <p className="muted">
              Mova a reta. A faixa tracejada encosta na avaliação mais perto; quanto mais larga, mais
              segura a decisão para uma avaliação nova.
            </p>
          </>
        }
        figure={
          <Bars
            label="As 30 avaliações; a altura é a distância até a sua reta"
            caption="Altura = distância até a reta. Acesas: do lado certo; apagadas: do lado errado."
            rows={5}
            cols={6}
            maxH={28}
            scale={2.2}
            heights={ml.dist.map((d) => 2 + Math.min(26, Math.abs(d) * 9))}
            hi={ml.dist.flatMap((d, i) => (d >= 0 ? [i] : []))}
            lo={ml.dist.flatMap((d, i) => (d < 0 ? [i] : []))}
            mark={ml.nearest}
            describe={(i) => describe(REVIEWS, i, ` · distância ${num(ml.dist[i] ?? 0, 2)}`)}
          />
        }
        lab={
          <div className="lab">
            <ReviewPlot label={`Avaliações por atraso e nota do entregador, com a sua reta; ${ml.errors} erros`}>
              {ml.errors === 0 ? (
                <>
                  <Seg seg={clipLine({ a: -slope, c: 1, d: height + off }, XD, YD)} s={S} className="ghost-line" />
                  <Seg seg={clipLine({ a: -slope, c: 1, d: height - off }, XD, YD)} s={S} className="ghost-line" />
                </>
              ) : null}
              <Seg seg={clipLine(ml.line, XD, YD)} s={S} className="fit-line" />
              <Dots rows={REVIEWS} rings={[ml.nearest]} />
            </ReviewPlot>
            <div className="controls">
              <Slider label="inclin." value={slope} min={0} max={0.1} step={0.001} onChange={setSlope} display={`+${num(slope, 3)}`} />
              <Slider label="altura" value={height} min={2.5} max={4.5} step={0.005} onChange={setHeight} display={num(height, 2)} />
            </div>
            <div className="readouts">
              <Readout label="erros" value={String(ml.errors)} tone={ml.errors ? 'critical' : 'healthy'} />
              <Readout label="folga" value={ml.errors ? 'negativa' : pct(ratio)} tone={tone} hint="da maior possível" />
            </div>
            <div className="row">
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  setSlope(BEST.slope);
                  setHeight(BEST.height);
                }}
              >
                Mostrar a reta de maior folga
              </button>
            </div>
            <p className="lab-note num">
              nota = {num(slope, 4)} · atraso + {num(height, 3)}: acima da reta, positiva
            </p>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const { idx, m } = REMOVED[removed];
    const sv = supportIdx(m).map((k) => (idx !== null && k >= idx ? k + 1 : k));
    const now = slopeForm(levelLine(m, 0) ?? { a: 0, c: 1, d: 0 });
    const moved = Math.abs((now?.slope ?? 0) - BEST.slope) > 1e-4 || Math.abs((now?.height ?? 0) - BEST.height) > 1e-3;
    const width = marginMinutes(m) ?? 0;
    return (
      <StepLayout
        text={
          <>
            <p>
              O treino do SVM acha a reta de maior folga sozinho. A faixa vai da reta até as avaliações mais
              perto, dos dois lados. As que encostam na borda são os <strong>vetores de suporte</strong>:
              aqui, só {HARD_SV.length} de {REVIEWS.length}.
            </p>
            <Formula>
              f(x) = w · x + b &nbsp;·&nbsp; faixa: f = −1 até f = +1
              <br />
              largura = 2 / ‖w‖ → o treino deixa ‖w‖ o menor possível
            </Formula>
            <p>
              Só eles definem a reta. Tire uma avaliação longe da faixa: nada muda. Tire um vetor de
              suporte: a reta se move. A logística da aula 06 é diferente: todo ponto puxa um pouco a curva.
            </p>
            <p className="muted">
              Como na aula 05, o SVM mede distâncias: padronize as colunas antes, senão os minutos (0 a 40)
              engolem a nota (3 a 5).
            </p>
          </>
        }
        figure={
          <Bars
            label="As 30 avaliações; a altura é o quanto cada uma está longe da faixa"
            caption="Altura = y·f(x), a distância até a reta. Acesos: os vetores de suporte (y·f = 1)."
            rows={5}
            cols={6}
            maxH={28}
            scale={2.2}
            heights={REVIEWS.map((p, i) => (i === idx ? 1 : 2 + Math.min(26, yf(m, p) * 4)))}
            hi={sv}
            lo={idx === null ? [] : [idx]}
            describe={(i) => describe(REVIEWS, i, ` · y·f ${num(yf(m, REVIEWS[i] ?? OUTLIER), 2)}`)}
          />
        }
        lab={
          <div className="lab">
            <ReviewPlot label={`Reta do SVM com a faixa e ${sv.length} vetores de suporte circulados`}>
              {moved ? <Band m={HARD} /> : null}
              <Band m={m} />
              <Dots rows={REVIEWS} rings={sv} hidden={idx} />
            </ReviewPlot>
            <div className="row">
              <button type="button" className="button" aria-pressed={removed === 'far'} onClick={() => setRemoved('far')}>
                Tirar uma avaliação longe
              </button>
              <button type="button" className="button" aria-pressed={removed === 'near'} onClick={() => setRemoved('near')}>
                Tirar um vetor de suporte
              </button>
              <button type="button" className="button" onClick={() => setRemoved('none')}>
                Voltar todas
              </button>
            </div>
            <div className="readouts">
              <Readout label="vetores de suporte" value={String(sv.length)} />
              <Readout label="faixa" value={fmtMin(width)} hint="de atraso, com a nota fixa" />
              <Readout label="a reta mudou?" value={moved ? 'sim' : 'não'} tone={moved ? 'pressured' : 'healthy'} />
            </div>
            <p className="lab-note">
              {idx === null
                ? 'Circulados: os vetores de suporte. Tracejado: as bordas da faixa.'
                : `Tirada: ${describe(REVIEWS, idx)}.${moved ? ' A linha fina tracejada é a reta antiga.' : ''}`}
            </p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const m = C_MODELS[cIdx] ?? HARD;
    const C = C_STEPS[cIdx] ?? 1;
    const sv = supportIdx(m);
    const inside = WITH.filter((p) => yf(m, p) < 1 - 1e-6).length;
    const accepts = yf(m, OUTLIER) > 0;
    const acc = accuracy(m, WITH);
    return (
      <StepLayout
        text={
          <>
            <p>
              Na vida real sempre aparece uma avaliação <strong>fora da curva</strong>: {OUTLIER.delay} min de
              atraso, entregador {fmtRating(OUTLIER.rating)}, e mesmo assim positiva (“valeu a espera”).
              Para acertar também essa, a reta teria de se torcer toda.
            </p>
            <p>
              O <strong>C</strong> diz quanto custa cada avaliação dentro da faixa ou do lado errado:
            </p>
            <Formula>custo = ½‖w‖² + C · Σ max(0, 1 − y·f(x))</Formula>
            <ul>
              <li>
                <strong>C pequeno</strong>: margem <strong>flexível</strong>. Aceita alguns erros e fica com
                uma faixa larga; ignora a exceção.
              </li>
              <li>
                <strong>C grande</strong>: margem <strong>dura</strong>. Se torce para acertar todo mundo e a
                faixa fica fina. É o overfitting da aula 07 com outra cara.
              </li>
            </ul>
            <p className="muted">Mova o C e veja a reta girar para engolir a exceção.</p>
          </>
        }
        figure={
          <Bars
            label="Largura da faixa para cada valor de C"
            caption={`Altura = largura da faixa. Acesos: os C que acertam a exceção. O ponto é o C = ${fmtC(C)}.`}
            rows={1}
            cols={C_STEPS.length}
            maxH={30}
            scale={2.6}
            heights={C_WIDTH.map((w) => 2 + (28 * w) / (C_WIDTH[0] || 1))}
            hi={C_MODELS.flatMap((k, i) => (yf(k, OUTLIER) > 0 ? [i] : []))}
            mark={cIdx}
            describe={(i) => `C = ${fmtC(C_STEPS[i] ?? 0)} · faixa ${fmtMin(C_WIDTH[i] ?? 0)}`}
          />
        }
        lab={
          <div className="lab">
            <ReviewPlot label={`SVM com C ${fmtC(C)}; faixa de ${fmtMin(marginMinutes(m) ?? 0)}`}>
              <Band m={m} />
              <Dots rows={WITH} rings={sv} />
              <text className="tick" x={S.x(OUTLIER.delay) + 8} y={S.y(OUTLIER.rating) + 3}>
                valeu a espera
              </text>
            </ReviewPlot>
            <div className="controls">
              <Slider
                label="C"
                value={cIdx}
                min={0}
                max={C_STEPS.length - 1}
                step={1}
                onChange={setCIdx}
                display={C === HARD_C ? `${fmtC(C)} (dura)` : fmtC(C)}
              />
            </div>
            <div className="readouts">
              <Readout label="faixa" value={fmtMin(marginMinutes(m) ?? 0)} hint="de atraso" />
              <Readout label="na faixa ou erradas" value={String(inside)} hint={`de ${WITH.length}`} />
              <Readout
                label="a exceção"
                value={accepts ? 'acertada' : 'ignorada'}
                tone={accepts ? 'pressured' : 'healthy'}
                hint={`acerto no treino ${pct(acc)}`}
              />
            </div>
            <p className="lab-note">
              Circulados: os {sv.length} vetores de suporte. Com C pequeno, toda avaliação dentro da faixa vira
              vetor de suporte.
            </p>
          </div>
        }
      />
    );
  }

  const rbf = kind > 0;
  const m = rbf ? (SCHED_RBF[kind - 1] ?? SCHED_LIN) : SCHED_LIN;
  const sv = supportIdx(m);
  const acc = accuracy(m, SCHEDULED);
  const wrong = SCHEDULED.flatMap((p, i) => (yf(m, p) > 0 ? [] : [i]));
  return (
    <StepLayout
      text={
        <>
          <p>
            Agora, <strong>pedidos agendados</strong>: o cliente marcou a hora. Chegar atrasado irrita, e
            chegar <strong>cedo demais</strong> também (ninguém em casa, comida esfriando). As positivas ficam
            no meio, e nenhuma reta separa um miolo.
          </p>
          <p>
            O truque do <strong>kernel</strong>: em vez de uma reta nas colunas originais, o SVM compara
            avaliações por semelhança. O kernel <strong>RBF</strong> diz que duas avaliações são parecidas se
            estão perto:
          </p>
          <Formula>K(a, b) = e^(−γ · distância²)</Formula>
          <p>
            É como ganhar colunas novas onde o miolo vira separável por uma reta, sem calcular essas colunas.
            O <strong>γ</strong> controla o alcance: alto demais, cada ponto vira uma ilha (decorou).
          </p>
          <Callout title="Quando usar SVM">
            <p>
              Bom com poucos dados (centenas a dezenas de milhares de linhas), muitas colunas (como texto) e
              fronteiras curvas. Fica lento com milhões de linhas e não dá probabilidade direto: aí a
              logística ou as árvores costumam ganhar.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label="Os 36 pedidos agendados; a altura é a nota do entregador"
          caption={`Acesos: os pedidos que o modelo acerta. Apagados: os ${wrong.length} que erra.`}
          rows={6}
          cols={6}
          maxH={28}
          scale={2}
          heights={SCHEDULED.map((p) => 2 + 13 * (p.rating - 3))}
          hi={SCHEDULED.flatMap((_, i) => (wrong.includes(i) ? [] : [i]))}
          lo={wrong}
          describe={(i) => {
            const p = SCHEDULED[i];
            return p
              ? `pedido ${i + 1} · ${p.delay < 0 ? `${-p.delay} min antes` : `${p.delay} min depois`} · entregador ${fmtRating(p.rating)} · ${p.positive ? 'positiva' : 'negativa'}`
              : '';
          }}
        />
      }
      lab={
        <div className="lab">
          <Plot
            s={SS}
            xd={SXD}
            yd={YD}
            xTicks={[-30, -15, 0, 15, 30]}
            yTicks={[3, 3.5, 4, 4.5, 5]}
            fmtY={fmtRating}
            xLabel="diferença do horário marcado (min)"
            yLabel="nota do entregador"
            label={`Pedidos agendados com a fronteira do modelo ${KINDS[kind] ?? ''}; acerto ${pct(acc)}`}
          >
            <line className="probe" x1={SS.x(0)} x2={SS.x(0)} y1={SS.y(YD[0])} y2={SS.y(YD[1])} />
            {rbf ? (
              (RBF_SEGS[kind - 1] ?? []).map((seg, i) => <Seg key={i} seg={seg} s={SS} className="fit-line" />)
            ) : (
              <Band m={m} s={SS} xd={SXD} />
            )}
            <Dots rows={SCHEDULED} s={SS} rings={sv} />
          </Plot>
          <div className="controls">
            <div className="segmented small" role="group" aria-label="Kernel">
              {KINDS.map((k, i) => (
                <button key={k} type="button" aria-pressed={kind === i} onClick={() => setKind(i)}>
                  {k}
                </button>
              ))}
            </div>
          </div>
          <div className="readouts">
            <Readout label="acerto" value={pct(acc)} tone={acc === 1 ? 'healthy' : acc > 0.85 ? 'pressured' : 'critical'} />
            <Readout
              label="vetores de suporte"
              value={`${sv.length} de ${SCHEDULED.length}`}
              tone={sv.length > SCHEDULED.length * 0.75 ? 'critical' : 'ok'}
              {...(sv.length > SCHEDULED.length * 0.75 ? { hint: 'decorou' } : {})}
            />
          </div>
          <p className="lab-note">
            Linha pontilhada: chegou na hora marcada. C = {KERNEL_C}. Circulados: os vetores de suporte.
          </p>
        </div>
      }
    />
  );
}

export const lesson16: LessonDef = {
  id: 'svm',
  title: 'SVM',
  summary: 'Avaliação positiva ou negativa no app de entrega: a reta de maior margem, vetores de suporte, o C e o kernel RBF.',
  minutes: 12,
  steps: ['Muitas retas separam', 'Vetores de suporte', 'Margem dura × flexível', 'Kernel: fronteira curva'],
  quiz: [
    {
      q: 'Várias retas separam as avaliações sem erro. Qual o SVM escolhe?',
      options: [
        'A que passa mais perto das avaliações positivas',
        'A de maior margem: a maior folga até a avaliação mais perto, dos dois lados',
        'A primeira que o treino encontra',
        'A que tem a maior probabilidade média, como a logística',
      ],
      answer: 1,
      why: 'Com folga grande, uma avaliação nova um pouco diferente ainda cai do lado certo. A largura da faixa é 2/‖w‖, e o treino a deixa a maior possível.',
    },
    {
      q: 'Você tira do treino uma avaliação que não é vetor de suporte. O que acontece com a reta?',
      options: [
        'Nada: só os vetores de suporte definem a reta',
        'Ela gira um pouco, como na regressão logística',
        'A faixa fica mais larga',
        'O SVM precisa de mais dados e para de funcionar',
      ],
      answer: 0,
      why: 'Os pontos longe da faixa têm α = 0 e não entram na conta de w. Só quem encosta na faixa (ou a invade) importa.',
    },
    {
      q: 'Com C = 1000 o SVM acerta 100% do treino, mas a faixa ficou finíssima. O que isso indica?',
      options: [
        'É o melhor modelo possível: zero erros',
        'Falta usar o kernel RBF',
        'Margem dura demais: a reta se torceu para uma exceção e deve errar mais em avaliações novas',
        'O C não muda a reta, só a velocidade do treino',
      ],
      answer: 2,
      why: 'C alto cobra caro cada erro, então o SVM sacrifica a margem para acertar a exceção. Um C menor aceita um erro e generaliza melhor. Escolha o C em dados que o modelo não viu (validação).',
    },
  ],
  python: python16,
  challenge: challenge16,
  Body,
};
