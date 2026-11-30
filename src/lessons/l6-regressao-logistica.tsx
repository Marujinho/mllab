import { useState, type ReactNode } from 'react';
import { fmt, leastSquares } from '../data/apartments';
import { boundaryX, confusion, fitLogistic, KM, logLoss, MATCH, mseProb, PAIRS, predictProba, sigmoid } from '../data/dating';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge6, python6 } from './py/l6';
import type { LessonDef } from './types';

const N = PAIRS.length;
const ROWS = 4;
const COLS = N / ROWS;
const LINE = leastSquares(KM, MATCH);
const BEST = fitLogistic(KM, MATCH);
const BEST_P = predictProba(BEST.w, BEST.b, KM);
const BEST_LOSS = logLoss(MATCH, BEST_P);
const MATCHES = MATCH.reduce((s, y) => s + y, 0);

const XD: [number, number] = [0, 30];
const YD: [number, number] = [-0.3, 1.2];
const S = makeScale(XD, YD);
const CURVE_X = Array.from({ length: 121 }, (_, i) => (XD[1] * i) / 120);
const clampY = (y: number) => Math.min(YD[1], Math.max(YD[0], y));
const curvePath = (w: number, b: number) =>
  'M' + CURVE_X.map((x) => `${S.x(x).toFixed(1)} ${S.y(sigmoid(w * x + b)).toFixed(1)}`).join('L');
const jitter = (i: number) => (((i * 7) % 9) - 4) * 0.012;
const pct = (r: number, d = 0) => `${fmt(r * 100, d)}%`;
const describePair = (i: number, extra: string) => {
  const p = PAIRS[i];
  return p ? `${p.fromName} viu ${p.toName} · ${fmt(p.km, 1)} km · ${p.match ? 'match' : 'sem match'} · ${extra}` : '';
};

function lossTone(l: number): Tone {
  const r = l / BEST_LOSS;
  return r < 1.05 ? 'healthy' : r < 1.6 ? 'pressured' : 'critical';
}

function Body({ step }: { step: number }) {
  const [w, setW] = useState(-0.3);
  const [b, setB] = useState(0.5);
  const [probe, setProbe] = useState(25);
  const [showBest, setShowBest] = useState(false);
  const [threshold, setThreshold] = useState(0.5);

  const ps = predictProba(w, b, KM);
  const loss = logLoss(MATCH, ps);
  const mse = mseProb(MATCH, ps);

  const points = (cls: (i: number) => string) =>
    KM.map((x, i) => <circle key={i} className={cls(i)} cx={S.x(x)} cy={S.y((MATCH[i] ?? 0) + jitter(i))} r={3.4} />);

  const plot = (label: string, children: ReactNode, onPointer?: (km: number) => void) => (
    <Plot
      s={S}
      xd={XD}
      yd={YD}
      xTicks={[0, 5, 10, 15, 20, 25, 30]}
      yTicks={[0, 0.5, 1]}
      fmtY={(v) => fmt(v, 1)}
      xLabel="distância (km)"
      yLabel="deu match? / p"
      label={label}
      {...(onPointer ? { onPointer: (px: number) => onPointer(Math.round(Math.min(30, Math.max(0, S.ix(px))) * 2) / 2) } : {})}
    >
      {children}
    </Plot>
  );

  const sliders = (
    <div className="controls">
      <Slider label="w" value={w} min={-2} max={0.5} step={0.01} onChange={setW} display={fmt(w, 2)} />
      <Slider label="b" value={b} min={-4} max={5} step={0.05} onChange={setB} display={fmt(b, 2)} />
    </div>
  );

  const matchFigure = (caption: string) => (
    <Bars
      label="Os 48 pares da aula 4: um bloco por par"
      caption={caption}
      rows={ROWS}
      cols={COLS}
      maxH={22}
      scale={1.9}
      heights={KM.map((x) => 2 + (18 * (30 - x)) / 30)}
      hi={MATCH.flatMap((y, i) => (y === 1 ? [i] : []))}
      describe={(i) => describePair(i, '')}
    />
  );

  if (step === 0) {
    const pred = LINE.w * probe + LINE.b;
    const out = pred < 0 || pred > 1;
    return (
      <StepLayout
        text={
          <>
            <p>
              De volta ao app de namoro: com a tabela de pares da aula anterior, queremos prever{' '}
              <strong>vai dar match?</strong> O rótulo agora é sim ou não (1 ou 0). Isso é{' '}
              <strong>classificação</strong>.
            </p>
            <p>
              A primeira ideia: usar a regressão linear da aula 2 com a distância. A reta até desce
              com os km, mas veja o que ela diz para um par a 25 km: um número{' '}
              <strong>menor que zero</strong>. E perto o bastante, poderia passar de 1.
            </p>
            <p>
              O que queremos é uma <strong>probabilidade</strong>: um número entre 0 e 1, como “35% de
              chance de match”. Uma reta não respeita esse limite.
            </p>
          </>
        }
        figure={matchFigure('Mais alto = mais perto. Acesos: os 8 pares com match.')}
        lab={
          <div className="lab">
            {plot(
              `Pares por distância, com a reta da regressão linear; em ${probe} km ela prevê ${fmt(pred, 2)}`,
              <>
                <line className="ghost-line" x1={S.x(0)} x2={S.x(30)} y1={S.y(0)} y2={S.y(0)} />
                <line className="ghost-line" x1={S.x(0)} x2={S.x(30)} y1={S.y(1)} y2={S.y(1)} />
                <line className="fit-line" x1={S.x(0)} y1={S.y(clampY(LINE.b))} x2={S.x(30)} y2={S.y(clampY(LINE.w * 30 + LINE.b))} />
                {points((i) => (MATCH[i] ? 'pt hi tone-healthy' : 'pt dim'))}
                <line className="probe" x1={S.x(probe)} x2={S.x(probe)} y1={S.y(YD[0])} y2={S.y(clampY(pred))} />
                <circle className={`pt hi ${out ? 'tone-critical' : ''}`} cx={S.x(probe)} cy={S.y(clampY(pred))} r={4.5} />
              </>,
              setProbe,
            )}
            <div className="controls">
              <Slider label="distância" value={probe} min={0} max={30} step={0.5} onChange={setProbe} display={`${fmt(probe, 1)} km`} />
            </div>
            <div className="readouts">
              <Readout label="a reta prevê" value={fmt(pred, 2)} tone={out ? 'critical' : 'ok'} hint={out ? 'fora de 0 a 1' : 'entre 0 e 1'} />
              <Readout label="reta" value={`${fmt(LINE.w, 3)} · km + ${fmt(LINE.b, 2)}`} />
            </div>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const z = w * probe + b;
    const p = sigmoid(z);
    return (
      <StepLayout
        text={
          <>
            <p>
              A <strong>regressão logística</strong> calcula a mesma conta da reta, z = w·x + b, e
              passa o resultado pela <strong>sigmoide</strong>, uma curva em S que espreme qualquer
              número entre 0 e 1:
            </p>
            <Formula>p = 1 / (1 + e^−(w · km + b))</Formula>
            <ul>
              <li>z muito negativo: p perto de 0. z = 0: p = 50%. z muito positivo: p perto de 1.</li>
              <li>
                <strong>w negativo</strong>: quanto mais longe, menor a chance. Quanto maior |w|, mais
                íngreme a curva.
              </li>
              <li>
                <strong>b</strong> desloca a curva: muda a chance de um par que mora perto.
              </li>
            </ul>
            <p>Mexa em w e b e tente fazer a curva passar alta nos matches e baixa nos outros.</p>
          </>
        }
        figure={matchFigure(`Em ${fmt(probe, 1)} km, p = ${pct(p)}.`)}
        lab={
          <div className="lab">
            {plot(
              `Curva sigmoide com w ${fmt(w)} e b ${fmt(b)}; em ${probe} km, p ${pct(p)}`,
              <>
                <line className="ghost-line" x1={S.x(0)} x2={S.x(30)} y1={S.y(0.5)} y2={S.y(0.5)} />
                <path className="curve" d={curvePath(w, b)} />
                {points((i) => (MATCH[i] ? 'pt hi tone-healthy' : 'pt dim'))}
                <line className="probe" x1={S.x(probe)} x2={S.x(probe)} y1={S.y(YD[0])} y2={S.y(p)} />
                <circle className="pt hi" cx={S.x(probe)} cy={S.y(p)} r={4.5} />
              </>,
              setProbe,
            )}
            {sliders}
            <div className="controls">
              <Slider label="distância" value={probe} min={0} max={30} step={0.5} onChange={setProbe} display={`${fmt(probe, 1)} km`} />
            </div>
            <div className="readouts">
              <Readout label="z = w·km + b" value={fmt(z, 2)} />
              <Readout label="p(match)" value={pct(p, 1)} />
            </div>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const t = lossTone(loss);
    const per = ps.map((p, i) => -Math.log(Math.max(1e-15, MATCH[i] ? p : 1 - p)));
    const worst = per.reduce((k, l, i) => (l > (per[k] ?? 0) ? i : k), 0);
    return (
      <StepLayout
        text={
          <>
            <p>
              Para treinar precisamos de uma função de custo. Na classificação, o padrão é o{' '}
              <strong>log-loss</strong> (entropia cruzada):
            </p>
            <Formula>log-loss = −média( y·log p + (1 − y)·log(1 − p) )</Formula>
            <p>
              Para um match (y = 1), custa −log p. Dizer 90% custa 0,11; dizer 1% custa 4,6. O log-loss{' '}
              <strong>pune muito</strong> um erro confiante, enquanto o EQM nunca passa de 1 por par.
              E com a sigmoide, o EQM vira uma paisagem com platôs onde o gradiente quase some.
            </p>
            <p>
              Não há fórmula fechada para o melhor w e b: o computador desce o log-loss com o{' '}
              <strong>gradiente descendente</strong> da aula 3. Os traços mostram o erro de cada par.
            </p>
          </>
        }
        figure={
          <Bars
            label="Log-loss de cada par"
            caption="Altura = custo de cada par. O mais alto está aceso."
            rows={ROWS}
            cols={COLS}
            maxH={28}
            scale={1.9}
            heights={per.map((l) => 1 + Math.min(26, l * 6))}
            hi={[worst]}
            describe={(i) => describePair(i, `custo ${fmt(per[i] ?? 0, 2)}`)}
          />
        }
        lab={
          <div className="lab">
            {plot(
              `Curva sigmoide e o erro de cada par; log-loss ${fmt(loss, 3)}`,
              <>
                {showBest ? <path className="curve ghost-line" d={curvePath(BEST.w, BEST.b)} /> : null}
                {KM.map((x, i) => (
                  <line
                    key={`r${i}`}
                    className={`residual tone-${t}`}
                    x1={S.x(x)}
                    x2={S.x(x)}
                    y1={S.y((MATCH[i] ?? 0) + jitter(i))}
                    y2={S.y(ps[i] ?? 0)}
                  />
                ))}
                <path className="curve" d={curvePath(w, b)} />
                {points((i) => (MATCH[i] ? 'pt hi tone-healthy' : 'pt dim'))}
              </>,
            )}
            {sliders}
            <div className="readouts">
              <Readout label="log-loss" value={fmt(loss, 3)} tone={t} hint={`mínimo ${fmt(BEST_LOSS, 3)}`} />
              <Readout label="EQM" value={fmt(mse, 3)} hint="só para comparar" />
            </div>
            <div className="row">
              <button type="button" className="button" onClick={() => setShowBest(!showBest)}>
                {showBest ? 'Esconder a melhor curva' : 'Mostrar a melhor curva'}
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  setW(Math.round(BEST.w * 100) / 100);
                  setB(Math.round(BEST.b * 20) / 20);
                  setShowBest(true);
                }}
              >
                Usar a melhor curva
              </button>
            </div>
            <p className="lab-note num">
              melhor: w = {fmt(BEST.w, 3)} · b = {fmt(BEST.b, 3)}
            </p>
          </div>
        }
      />
    );
  }

  const c = confusion(MATCH, BEST_P, threshold);
  const bx = boundaryX(BEST.w, BEST.b, threshold);
  const wrong = BEST_P.flatMap((p, i) => ((p >= threshold) !== (MATCH[i] === 1) ? [i] : []));
  // Comparado com o chute “nunca dá match”, que acerta N − MATCHES.
  const accTone: Tone = c.correct > N - MATCHES ? 'healthy' : c.correct === N - MATCHES ? 'pressured' : 'critical';
  return (
    <StepLayout
      text={
        <>
          <p>
            O modelo dá uma probabilidade; o app precisa de uma decisão: mostrar o par como “provável
            match” ou não. Para isso escolhemos um <strong>limiar</strong>:
          </p>
          <Formula>
            match se p ≥ {fmt(threshold, 2)}
            {bx !== null && bx > 0 ? ` (até ${fmt(bx, 1)} km)` : ''}
          </Formula>
          <ul>
            <li>
              <strong>Limiar baixo</strong>: pega quase todo match, mas gera muitos alarmes falsos.
            </li>
            <li>
              <strong>Limiar alto</strong>: quase nunca erra quando diz “match”, mas perde muitos.
            </li>
          </ul>
          <p>
            Não há limiar certo: depende do custo de cada erro. Repare que “nunca dá match” já acerta{' '}
            {N - MATCHES} de {N}: o número de acertos sozinho engana. Na aula de métricas medimos isso
            direito.
          </p>
        </>
      }
      figure={
        <Bars
          label="Os 48 pares; acesos os que o modelo erra com este limiar"
          caption={`Acesos: os ${wrong.length} pares que o modelo erra.`}
          rows={ROWS}
          cols={COLS}
          maxH={22}
          scale={1.9}
          heights={BEST_P.map((p) => 2 + 18 * p)}
          hi={wrong}
          describe={(i) => describePair(i, `p ${pct(BEST_P[i] ?? 0)}`)}
        />
      }
      lab={
        <div className="lab">
          {plot(
            `Melhor curva e limiar ${fmt(threshold, 2)}; ${c.correct} de ${N} acertos`,
            <>
              <line className="ghost-line" x1={S.x(0)} x2={S.x(30)} y1={S.y(threshold)} y2={S.y(threshold)} />
              {bx !== null && bx >= 0 && bx <= 30 ? (
                <line className="probe" x1={S.x(bx)} x2={S.x(bx)} y1={S.y(YD[0])} y2={S.y(YD[1])} />
              ) : null}
              <path className="curve" d={curvePath(BEST.w, BEST.b)} />
              {points((i) => ((BEST_P[i] ?? 0) >= threshold === (MATCH[i] === 1) ? 'pt hi tone-healthy' : 'pt hi tone-critical'))}
            </>,
          )}
          <div className="controls">
            <Slider label="limiar" value={threshold} min={0} max={1} step={0.01} onChange={setThreshold} display={pct(threshold)} />
          </div>
          <div className="readouts">
            <Readout label="acertos" value={`${c.correct} de ${N}`} tone={accTone} hint={pct(c.correct / N)} />
            <Readout label="alarmes falsos" value={String(c.fp)} hint="disse match, não era" />
            <Readout label="matches perdidos" value={String(c.fn)} hint={`de ${MATCHES}`} />
          </div>
          <p className="lab-note">Verde: acertou. Vermelho: errou. Usamos a melhor curva do passo anterior.</p>
        </div>
      }
    />
  );
}

export const lesson6: LessonDef = {
  id: 'regressao-logistica',
  title: 'Regressão logística',
  summary: 'Vai dar match? Sigmoide, probabilidade, log-loss e o limiar de decisão.',
  minutes: 11,
  steps: ['Sim ou não', 'A sigmoide', 'Log-loss', 'O limiar'],
  quiz: [
    {
      q: 'Por que uma reta (regressão linear) não serve bem para prever “deu match”?',
      options: [
        'Porque ela pode prever valores menores que 0 ou maiores que 1, que não são probabilidades',
        'Porque ela é lenta de treinar',
        'Porque só funciona com uma feature',
        'Porque não usa w e b',
      ],
      answer: 0,
      why: 'A reta continua para sempre: a 25 km ela já prevê menos de 0. A sigmoide prende a saída entre 0 e 1.',
    },
    {
      q: 'Com w negativo na distância, o que acontece com p(match) quando os km aumentam?',
      options: ['Aumenta', 'Diminui', 'Fica em 50%', 'Passa de 1'],
      answer: 1,
      why: 'z = w·km + b cai quando km cresce, e a sigmoide de um z menor é uma probabilidade menor.',
    },
    {
      q: 'O que acontece ao baixar o limiar de 50% para 20%?',
      options: [
        'O modelo é treinado de novo',
        'As probabilidades mudam',
        'Mais pares viram “match”: perdemos menos matches, mas temos mais alarmes falsos',
        'Menos pares viram “match”',
      ],
      answer: 2,
      why: 'O limiar não muda o modelo, só a decisão. Mais baixo, mais pares passam: troca matches perdidos por alarmes falsos.',
    },
  ],
  python: python6,
  challenge: challenge6,
  Body,
};
