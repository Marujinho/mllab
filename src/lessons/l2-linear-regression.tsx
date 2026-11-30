import { useState } from 'react';
import { APARTMENTS, XS, YS, fmt, leastSquares, mse } from '../data/apartments';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge2, python2 } from './py/l2';
import type { LessonDef } from './types';

const BEST = leastSquares();
const BEST_MSE = mse(BEST.w, BEST.b);
const XD: [number, number] = [20, 130];
const YD: [number, number] = [0, 1400];
const S = makeScale(XD, YD);
const N = APARTMENTS.length;

const priceHeights = YS.map((y) => 2 + (26 * y) / 1200);

function tone(m: number): Tone {
  const r = m / BEST_MSE;
  return r < 1.1 ? 'healthy' : r < 2.5 ? 'pressured' : 'critical';
}

function Body({ step }: { step: number }) {
  const [w, setW] = useState(5);
  const [b, setB] = useState(150);
  const [area, setArea] = useState(75);
  const [showBest, setShowBest] = useState(false);

  const pred = (x: number) => w * x + b;
  const errs = XS.map((x, i) => pred(x) - (YS[i] ?? 0));
  const m = mse(w, b);
  const t = tone(m);
  const errHeights = errs.map((e) => 1 + Math.min(28, (e * e) / 1500));
  const worst = errs.reduce((k, e, i) => (Math.abs(e) > Math.abs(errs[k] ?? 0) ? i : k), 0);

  const scatter = (opts: { residuals?: boolean; probe?: boolean; ghost?: boolean }) => (
    <Plot
      s={S}
      xd={XD}
      yd={YD}
      xTicks={[30, 60, 90, 120]}
      yTicks={[0, 400, 800, 1200]}
      xLabel="área (m²)"
      yLabel="preço (R$ mil)"
      label={`Pontos dos apartamentos e a reta com w ${fmt(w)} e b ${fmt(b, 0)}`}
      {...(opts.probe ? { onPointer: (px: number) => setArea(Math.round(Math.min(125, Math.max(25, S.ix(px))))) } : {})}
    >
      {opts.ghost ? (
        <line className="ghost-line" x1={S.x(XD[0])} y1={S.y(BEST.w * XD[0] + BEST.b)} x2={S.x(XD[1])} y2={S.y(BEST.w * XD[1] + BEST.b)} />
      ) : null}
      {opts.residuals
        ? XS.map((x, i) => (
            <line key={`r${i}`} className={`residual tone-${t}`} x1={S.x(x)} x2={S.x(x)} y1={S.y(YS[i] ?? 0)} y2={S.y(pred(x))} />
          ))
        : null}
      <line className="fit-line" x1={S.x(XD[0])} y1={S.y(pred(XD[0]))} x2={S.x(XD[1])} y2={S.y(pred(XD[1]))} />
      {XS.map((x, i) => (
        <circle key={i} className="pt" cx={S.x(x)} cy={S.y(YS[i] ?? 0)} r={3.2} />
      ))}
      {opts.probe ? (
        <g>
          <line className="probe" x1={S.x(area)} x2={S.x(area)} y1={S.y(0)} y2={S.y(pred(area))} />
          <line className="probe" x1={S.x(XD[0])} x2={S.x(area)} y1={S.y(pred(area))} y2={S.y(pred(area))} />
          <circle className="pt hi" cx={S.x(area)} cy={S.y(pred(area))} r={4.5} />
        </g>
      ) : null}
    </Plot>
  );

  const sliders = (
    <div className="controls">
      <Slider label="w" value={w} min={0} max={16} step={0.1} onChange={setW} display={fmt(w, 1)} />
      <Slider label="b" value={b} min={-200} max={400} step={5} onChange={setB} display={fmt(b, 0)} />
    </div>
  );

  if (step === 0) {
    return (
      <StepLayout
        text={
          <>
            <p>
              Olhando os pontos, dá para ver: quanto maior a área, maior o preço. A ideia mais simples
              de modelo é <strong>uma reta</strong> passando no meio deles.
            </p>
            <Formula>ŷ = w · x + b</Formula>
            <ul>
              <li>
                <strong>x</strong> é a feature (área) e <strong>ŷ</strong> (“y chapéu”) é o preço
                previsto.
              </li>
              <li>
                <strong>w</strong> é o <em>peso</em>: quantos R$ mil cada m² a mais soma ao preço.
                Muda a inclinação.
              </li>
              <li>
                <strong>b</strong> é o <em>viés</em>: desloca a reta para cima ou para baixo.
              </li>
            </ul>
            <p>
              <strong>Treinar</strong> o modelo é só isto: escolher w e b. Mexa nos controles e
              tente passar a reta pelo meio dos pontos.
            </p>
          </>
        }
        figure={
          <Bars
            label="Preço de cada apartamento, do menor para o maior"
            caption="A altura de cada bloco é o preço; a área cresce da esquerda para a direita."
            rows={1}
            cols={N}
            maxH={28}
            scale={2.1}
            heights={priceHeights}
            describe={(i) => `${XS[i]} m² · R$ ${YS[i]} mil`}
          />
        }
        lab={
          <div className="lab">
            {scatter({})}
            {sliders}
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
              Para saber se uma reta é boa, medimos quanto ela erra. Para cada apartamento, o{' '}
              <strong>erro</strong> é a distância vertical entre o preço real e o previsto (os traços
              no gráfico).
            </p>
            <Formula>EQM = média de (ŷ − y)²</Formula>
            <p>
              Elevamos ao quadrado para que erros para cima e para baixo não se cancelem, e para punir
              mais os erros grandes. A média disso é o <strong>erro quadrático médio</strong> (EQM),
              a nossa <em>função de custo</em>.
            </p>
            <p>
              Na figura, cada bloco agora é o erro ao quadrado daquele apartamento. Ajuste w e b até
              os blocos ficarem baixinhos e o EQM ficar verde.
            </p>
          </>
        }
        figure={
          <Bars
            label="Erro ao quadrado de cada apartamento"
            caption="Altura = erro ao quadrado. O mais alto está aceso."
            rows={1}
            cols={N}
            maxH={29}
            scale={2.1}
            heights={errHeights}
            hi={[worst]}
            describe={(i) => `apê ${i + 1} · erro ${fmt(errs[i] ?? 0, 0)} mil`}
          />
        }
        lab={
          <div className="lab">
            {scatter({ residuals: true })}
            {sliders}
            <div className="readouts">
              <Readout label="EQM" value={fmt(m, 0)} tone={t} />
              <Readout label="erro típico" value={`R$ ${fmt(Math.sqrt(m), 0)} mil`} tone={t} hint="raiz do EQM" />
            </div>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const gap = m / BEST_MSE;
    return (
      <StepLayout
        text={
          <>
            <p>
              Existe uma reta com o <strong>menor EQM possível</strong>. Para a regressão linear dá
              para calculá-la direto, com o método dos <strong>mínimos quadrados</strong>:
            </p>
            <Formula>
              w = Σ(x − x̄)(y − ȳ) / Σ(x − x̄)²
              <br />b = ȳ − w · x̄
            </Formula>
            <p>
              (x̄ e ȳ são as médias.) A reta tracejada é ela. Compare com a sua: quanto o seu EQM
              está acima do mínimo?
            </p>
            <Callout title="E quando não há fórmula?">
              <p>
                Na maioria dos modelos (redes neurais, por exemplo) não existe essa conta pronta. Aí
                a gente desce o erro aos poucos, um passo de cada vez: é a próxima aula.
              </p>
            </Callout>
          </>
        }
        figure={
          <Bars
            label="Erro ao quadrado de cada apartamento"
            caption="Com a melhor reta, os blocos ficam no mínimo possível."
            rows={1}
            cols={N}
            maxH={29}
            scale={2.1}
            heights={errHeights}
            hi={[worst]}
            describe={(i) => `apê ${i + 1} · erro ${fmt(errs[i] ?? 0, 0)} mil`}
          />
        }
        lab={
          <div className="lab">
            {scatter({ residuals: true, ghost: showBest })}
            {sliders}
            <div className="readouts">
              <Readout label="seu EQM" value={fmt(m, 0)} tone={t} hint={`${fmt(gap, 2)}× o mínimo`} />
              <Readout label="EQM mínimo" value={fmt(BEST_MSE, 0)} />
            </div>
            <div className="row">
              <button type="button" className="button" onClick={() => setShowBest(!showBest)}>
                {showBest ? 'Esconder a melhor reta' : 'Mostrar a melhor reta'}
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  setW(Math.round(BEST.w * 10) / 10);
                  setB(Math.round(BEST.b / 5) * 5);
                  setShowBest(true);
                }}
              >
                Usar a melhor reta
              </button>
            </div>
            <p className="lab-note num">
              melhor: w = {fmt(BEST.w, 2)} · b = {fmt(BEST.b, 1)}
            </p>
          </div>
        }
      />
    );
  }

  const nearest = XS.reduce((k, x, i) => (Math.abs(x - area) < Math.abs((XS[k] ?? 0) - area) ? i : k), 0);
  return (
    <StepLayout
      text={
        <>
          <p>
            Com w e b escolhidos, o modelo está pronto para <strong>prever</strong> o preço de um
            apartamento que ele nunca viu. É só aplicar a fórmula:
          </p>
          <Formula>
            ŷ = {fmt(w, 1)} · {area} + {fmt(b, 0)} = {fmt(pred(area), 0)}
          </Formula>
          <p>
            Arraste no gráfico ou use o controle de área. Repare que o modelo só sabe fazer retas: se
            o preço real crescesse de um jeito curvo, ele erraria de forma sistemática. Isso se chama{' '}
            <strong>underfitting</strong>.
          </p>
          <p className="muted">
            Dica: volte ao passo 3 e use a melhor reta antes de prever.
          </p>
        </>
      }
      figure={
        <Bars
          label="Preço de cada apartamento"
          caption={`O ponto marca o apartamento conhecido mais parecido (${XS[nearest]} m²).`}
          rows={1}
          cols={N}
          maxH={28}
          scale={2.1}
          heights={priceHeights}
          mark={nearest}
          describe={(i) => `${XS[i]} m² · R$ ${YS[i]} mil`}
        />
      }
      lab={
        <div className="lab">
          {scatter({ probe: true })}
          <div className="controls">
            <Slider label="área" value={area} min={25} max={125} step={1} onChange={setArea} display={`${area} m²`} />
          </div>
          <div className="readouts">
            <Readout label="preço previsto" value={`R$ ${fmt(pred(area), 0)} mil`} tone={tone(m) === 'healthy' ? 'healthy' : 'ok'} />
            <Readout label="modelo" value={`w ${fmt(w, 1)} · b ${fmt(b, 0)}`} />
          </div>
        </div>
      }
    />
  );
}

export const lesson2: LessonDef = {
  id: 'regressao-linear',
  title: 'Regressão linear',
  summary: 'Um modelo que é uma reta: peso, viés, erro quadrático médio e mínimos quadrados.',
  minutes: 10,
  steps: ['Uma reta', 'Medindo o erro', 'A melhor reta', 'Prevendo'],
  quiz: [
    {
      q: 'Em ŷ = w·x + b, o que muda quando você aumenta w?',
      options: [
        'A reta sobe sem girar',
        'A inclinação da reta',
        'Os dados',
        'Nada',
      ],
      answer: 1,
      why: 'w é o peso: multiplica x, então controla a inclinação. b desloca a reta.',
    },
    {
      q: 'Por que o erro é elevado ao quadrado no EQM?',
      options: [
        'Para o número ficar maior',
        'Porque a reta é quadrada',
        'Para deixar a conta mais rápida',
        'Para erros positivos e negativos não se cancelarem e punir erros grandes',
      ],
      answer: 3,
      why: 'Ao quadrado, todo erro vira positivo, e um erro de 2 pesa 4 vezes mais que um de 1.',
    },
    {
      q: 'O que significa “treinar” a regressão linear?',
      options: [
        'Escolher w e b que minimizam o erro nos dados de treino',
        'Coletar mais apartamentos',
        'Desenhar o gráfico',
        'Separar treino e teste',
      ],
      answer: 0,
      why: 'Treinar é ajustar os parâmetros (w e b) para o custo ficar o menor possível.',
    },
  ],
  python: python2,
  challenge: challenge2,
  Body,
};
