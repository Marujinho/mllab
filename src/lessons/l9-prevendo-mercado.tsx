import { useState, type ReactNode } from 'react';
import { fmt } from '../data/apartments';
import {
  ALWAYS_UP,
  DATES,
  LEAK_EVAL,
  MA20,
  MA5,
  MARKET_N,
  PRICES,
  REPEAT_YESTERDAY,
  RETURNS,
  ROWS,
  SHUFFLED_EVAL,
  SHUFFLED_SPLIT,
  TEST_DAYS,
  TIME_EVAL,
  TIME_SPLIT,
  VOL20,
  type Evaluation,
  type Split,
} from '../data/market';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge9, python9 } from './py/l9';
import type { LessonDef } from './types';

const pct = (v: number, d = 1) => `${fmt(v * 100, d)}%`;
const signed = (v: number, d = 2) => `${v > 0 ? '+' : ''}${pct(v, d)}`;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dateBr = (i: number) => {
  const d = DATES[i] ?? '';
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
};
/** Primeiro pregão de cada dois meses, para os rótulos do eixo. */
const MONTH_TICKS = DATES.flatMap((d, i) => (i > 0 && d.slice(5, 7) !== (DATES[i - 1] ?? '').slice(5, 7) && Number(d.slice(5, 7)) % 2 === 1 ? [i] : []));
const monthOf = (i: number) => MONTHS[Number((DATES[i] ?? '').slice(5, 7)) - 1] ?? '';

const XD: [number, number] = [0, MARKET_N - 1];
const YD: [number, number] = [26, 42];
const S = makeScale(XD, YD);
const pathOf = (vals: (number | null)[], s = S, from = 0) =>
  vals.reduce<string>((d, v, i) => (v === null || i < from ? d : `${d}${d ? 'L' : 'M'}${s.x(i).toFixed(1)} ${s.y(v).toFixed(1)}`), '');
const PRICE_PATH = pathOf(PRICES);
const MA5_PATH = pathOf(MA5);
const MA20_PATH = pathOf(MA20);
const UPS = RETURNS.filter((r): r is number => r !== null);
const UP_SHARE = UPS.filter((r) => r > 0).length / UPS.length;

/* O período de teste, ampliado no último passo. */
const TEST_START = ROWS[TIME_SPLIT.test[0] ?? 0]?.t ?? 0;
const ZX: [number, number] = [TEST_START - 4, MARKET_N - 1];
const TEST_PRICES = PRICES.slice(ZX[0]);
const ZY: [number, number] = [Math.floor(Math.min(...TEST_PRICES)) - 1, Math.ceil(Math.max(...TEST_PRICES)) + 1];
const ZY_TICKS = Array.from({ length: ZY[1] - ZY[0] + 1 }, (_, i) => ZY[0] + i).filter((v) => v % 2 === 0);
const ZS = makeScale(ZX, ZY);

const RD: [number, number] = [-0.08, 0.08];
const RS = makeScale(XD, RD);

/* Figura: 25 blocos, cada um a média de 10 pregões. */
const BLOCK = 10;
const NB = MARKET_N / BLOCK;
const BLOCK_AVG = Array.from({ length: NB }, (_, b) => PRICES.slice(b * BLOCK, (b + 1) * BLOCK).reduce((s, p) => s + p, 0) / BLOCK);
const lo = Math.min(...BLOCK_AVG);
const hiP = Math.max(...BLOCK_AVG);
const BLOCK_H = BLOCK_AVG.map((p) => 3 + (25 * (p - lo)) / (hiP - lo));
const blockOf = (day: number) => Math.min(NB - 1, Math.floor(day / BLOCK));
const testBlocks = (split: Split) => [...new Set(split.test.map((i) => blockOf(ROWS[i]?.t ?? 0)))];
const describeBlock = (b: number) => `${dateBr(b * BLOCK)} a ${dateBr(b * BLOCK + BLOCK - 1)} · média R$ ${fmt(BLOCK_AVG[b] ?? 0)}`;

/** Pontos de teste: verde onde o modelo acertou, vermelho onde errou. */
function TestDots({ split, ev, s }: { split: Split; ev: Evaluation; s: typeof S }) {
  return (
    <>
      {split.test.map((ri, k) => {
        const row = ROWS[ri];
        if (!row) return null;
        const ok = ev.testPred[k] === row.up;
        return <circle key={ri} className={`pt hi tone-${ok ? 'healthy' : 'critical'}`} cx={s.x(row.t)} cy={s.y(PRICES[row.t] ?? 0)} r={2.8} />;
      })}
    </>
  );
}

function Body({ step }: { step: number }) {
  const [view, setView] = useState<'price' | 'return'>('price');
  const [day, setDay] = useState(120);
  const [split, setSplit] = useState<'time' | 'shuffled'>('time');
  const [bug, setBug] = useState(false);

  const figure = (caption: string, hi: number[], mark: number | null) => (
    <Bars
      label="O ano da ação em 25 blocos: cada bloco é a média de 10 pregões"
      caption={caption}
      rows={1}
      cols={NB}
      maxH={28}
      scale={1.8}
      heights={BLOCK_H}
      hi={hi}
      mark={mark}
      describe={describeBlock}
    />
  );

  const priceChart = (children: ReactNode, label: string) => (
    <Plot
      s={S}
      xd={XD}
      yd={YD}
      xTicks={MONTH_TICKS}
      yTicks={[28, 32, 36, 40]}
      fmtX={monthOf}
      xLabel="pregões de 2025"
      yLabel="fechamento (R$)"
      label={label}
      onPointer={(px) => setDay(Math.round(Math.min(MARKET_N - 2, Math.max(0, S.ix(px)))))}
    >
      {children}
    </Plot>
  );

  const daySlider = (
    <div className="controls">
      <Slider label="pregão" value={day} min={0} max={MARKET_N - 2} step={1} onChange={setDay} display={dateBr(day)} />
    </div>
  );

  if (step === 0) {
    const r = RETURNS[day];
    const next = RETURNS[day + 1];
    return (
      <StepLayout
        text={
          <>
            <p>
              Um ano de pregões ({MARKET_N} dias) de uma ação parecida com PETR4: o preço de fechamento
              de cada dia. A série é <strong>simulada</strong>, com o formato e o sobe e desce de dados
              reais (cerca de 2% por dia). Com dados de verdade você leria um CSV baixado da B3 com{' '}
              <code>pd.read_csv</code>, ou usaria <code>yfinance.download("PETR4.SA")</code>.
            </p>
            <p>
              Prever o <em>preço</em> de amanhã engana: “igual a hoje” já erra só uns centavos e não
              ensina nada. O que importa é a <strong>variação</strong>, o <strong>retorno</strong>:
            </p>
            <Formula>retorno = fechamento de hoje / fechamento de ontem − 1</Formula>
            <p>
              E o rótulo vira uma pergunta de sim ou não: <strong>subiu amanhã?</strong> É uma
              classificação, como na aula de métricas.
            </p>
          </>
        }
        figure={figure('Cada bloco: a média de 10 pregões. O ponto marca o dia escolhido.', [], blockOf(day))}
        lab={
          <div className="lab">
            <div className="segmented" role="tablist" aria-label="Ver">
              <button type="button" role="tab" aria-selected={view === 'price'} onClick={() => setView('price')}>
                Preço
              </button>
              <button type="button" role="tab" aria-selected={view === 'return'} onClick={() => setView('return')}>
                Retorno
              </button>
            </div>
            {view === 'price' ? (
              priceChart(
                <>
                  <path className="curve" d={PRICE_PATH} />
                  <line className="probe" x1={S.x(day)} x2={S.x(day)} y1={S.y(YD[0])} y2={S.y(PRICES[day] ?? 0)} />
                  <circle className="pt hi" cx={S.x(day)} cy={S.y(PRICES[day] ?? 0)} r={4} />
                </>,
                `Fechamento diário; dia escolhido ${dateBr(day)}`,
              )
            ) : (
              <Plot
                s={RS}
                xd={XD}
                yd={RD}
                xTicks={MONTH_TICKS}
                yTicks={[-0.06, -0.03, 0, 0.03, 0.06]}
                fmtX={monthOf}
                fmtY={(v) => `${Math.round(v * 100)}%`}
                xLabel="pregões de 2025"
                yLabel="retorno do dia"
                label={`Retorno diário; dia escolhido ${dateBr(day)}`}
                onPointer={(px) => setDay(Math.round(Math.min(MARKET_N - 2, Math.max(0, RS.ix(px)))))}
              >
                {RETURNS.map((v, i) =>
                  v === null ? null : (
                    <line key={i} className={`residual tone-${v > 0 ? 'healthy' : 'critical'}`} x1={RS.x(i)} x2={RS.x(i)} y1={RS.y(0)} y2={RS.y(v)} />
                  ),
                )}
                <circle className="pt hi" cx={RS.x(day)} cy={RS.y(r ?? 0)} r={4} />
              </Plot>
            )}
            {daySlider}
            <div className="readouts">
              <Readout label="fechamento" value={`R$ ${fmt(PRICES[day] ?? 0)}`} />
              <Readout label="retorno do dia" value={r == null ? '—' : signed(r)} {...(r == null ? { hint: 'primeiro pregão' } : {})} />
              <Readout
                label="subiu amanhã?"
                value={next == null ? '—' : next > 0 ? 'sim' : 'não'}
                tone={next == null ? 'ok' : next > 0 ? 'healthy' : 'critical'}
                {...(next == null ? {} : { hint: `amanhã: ${signed(next)}` })}
              />
            </div>
            <p className="lab-note num">
              subiu em {pct(UP_SHARE, 0)} dos pregões · último fechamento R$ {fmt(PRICES[MARKET_N - 1] ?? 0)} em {dateBr(MARKET_N - 1)}
            </p>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const m5 = MA5[day];
    const m20 = MA20[day];
    const v = VOL20[day];
    const p = PRICES[day] ?? 0;
    return (
      <StepLayout
        text={
          <>
            <p>
              Para prever amanhã, o modelo só pode usar <strong>o que já se sabia no fechamento de
              hoje</strong>. Com o passado montamos as features:
            </p>
            <ul>
              <li>
                <strong>Retorno do último pregão</strong>: quanto variou hoje.
              </li>
              <li>
                <strong>Média móvel</strong> de 5 e de 20 dias: a média dos últimos fechamentos. Preço
                acima da média de 20 = vem subindo.
              </li>
              <li>
                <strong>Volatilidade</strong>: o desvio dos retornos dos últimos 20 pregões. Mede o
                quanto a ação está chacoalhando.
              </li>
            </ul>
            <p>
              Os primeiros 20 pregões não têm histórico para a média de 20: ficam de fora. Em pandas,
              tudo isso é <code>pct_change</code>, <code>rolling</code> e <code>shift</code>.
            </p>
          </>
        }
        figure={figure('O ponto marca o bloco do dia escolhido.', [], blockOf(day))}
        lab={
          <div className="lab">
            {priceChart(
              <>
                <path className="curve" d={PRICE_PATH} />
                <path className="ghost-line" d={MA5_PATH} fill="none" />
                <path className="tangent" d={MA20_PATH} fill="none" />
                <line className="probe" x1={S.x(day)} x2={S.x(day)} y1={S.y(YD[0])} y2={S.y(YD[1])} />
                {day >= 19 ? <line className="probe" x1={S.x(day - 19)} x2={S.x(day - 19)} y1={S.y(YD[0])} y2={S.y(YD[1])} /> : null}
                <circle className="pt hi" cx={S.x(day)} cy={S.y(p)} r={4} />
              </>,
              `Fechamento com médias móveis de 5 e 20 dias; dia ${dateBr(day)}`,
            )}
            {daySlider}
            <div className="readouts">
              <Readout label="retorno" value={RETURNS[day] == null ? '—' : signed(RETURNS[day] ?? 0)} />
              <Readout label="vs. média 5" value={m5 == null ? '—' : signed(p / m5 - 1)} {...(m5 == null ? { hint: 'sem 5 dias' } : {})} />
              <Readout label="vs. média 20" value={m20 == null ? '—' : signed(p / m20 - 1)} {...(m20 == null ? { hint: 'sem 20 dias' } : {})} />
              <Readout label="volatilidade" value={v == null ? '—' : pct(v, 2)} {...(v == null ? { hint: 'sem 20 retornos' } : {})} />
            </div>
            <p className="lab-note">
              linha cheia: preço · tracejada: média de 5 · colorida: média de 20 · as duas verticais
              marcam a janela de 20 pregões
            </p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const sp = split === 'time' ? TIME_SPLIT : SHUFFLED_SPLIT;
    const ev = split === 'time' ? TIME_EVAL : SHUFFLED_EVAL;
    return (
      <StepLayout
        text={
          <>
            <p>
              Treinamos uma regressão logística com essas features e guardamos {TEST_DAYS} pregões
              para teste. Há dois jeitos de escolher esses dias:
            </p>
            <ul>
              <li>
                <strong>Embaralhado</strong> (o padrão do <code>train_test_split</code>): dias de teste
                sorteados no ano todo. Acerto no teste: <strong>{pct(SHUFFLED_EVAL.testAcc)}</strong>.
              </li>
              <li>
                <strong>No tempo</strong>: treina até {dateBr(TEST_START - 1)}, testa daí em diante (~3 meses). Acerto:{' '}
                <strong>{pct(TIME_EVAL.testAcc)}</strong>.
              </li>
            </ul>
            <p>
              O embaralhado parece melhor, mas é trapaça: para “prever” um dia de março, o modelo treinou
              com abril, maio, dezembro. A ação tem fases de alta e de queda, e os vizinhos no tempo
              entregam a fase. No mundo real, ninguém tem o futuro no treino.
            </p>
            <p className="muted">
              Em série temporal, o teste é sempre o que vem depois. Com só {TEST_DAYS} dias de teste,
              alguns pontos de diferença também são sorte.
            </p>
          </>
        }
        figure={figure('Acesos: os blocos com dias de teste.', testBlocks(sp), null)}
        lab={
          <div className="lab">
            <div className="segmented" role="tablist" aria-label="Como separar o teste">
              <button type="button" role="tab" aria-selected={split === 'shuffled'} onClick={() => setSplit('shuffled')}>
                Embaralhado
              </button>
              <button type="button" role="tab" aria-selected={split === 'time'} onClick={() => setSplit('time')}>
                No tempo
              </button>
            </div>
            <Plot
              s={S}
              xd={XD}
              yd={YD}
              xTicks={MONTH_TICKS}
              yTicks={[28, 32, 36, 40]}
              fmtX={monthOf}
              xLabel="pregões de 2025"
              yLabel="fechamento (R$)"
              label={`Dias de teste ${split === 'time' ? 'no fim do ano' : 'sorteados no ano todo'}; acerto ${pct(ev.testAcc)}`}
            >
              <path className="curve" d={PRICE_PATH} />
              <TestDots split={sp} ev={ev} s={S} />
            </Plot>
            <div className="readouts">
              <Readout label="acerto no treino" value={pct(ev.trainAcc)} />
              <Readout
                label="acerto no teste"
                value={pct(ev.testAcc)}
                tone={split === 'shuffled' ? 'pressured' : 'ok'}
                hint={split === 'shuffled' ? 'espiou o futuro' : 'honesto'}
              />
            </div>
            <p className="lab-note">pontos: os dias de teste · verde: acertou se subiu amanhã · vermelho: errou</p>
          </div>
        }
      />
    );
  }

  const ev = bug ? LEAK_EVAL : TIME_EVAL;
  const modelTone: Tone = bug ? 'critical' : 'ok';
  return (
    <StepLayout
      text={
        <>
          <p>
            Todo modelo precisa vencer um <strong>baseline</strong>, uma regra boba. Nos mesmos{' '}
            {TEST_DAYS} pregões de teste:
          </p>
          <ul>
            <li>“Sempre sobe”: {pct(ALWAYS_UP)}.</li>
            <li>“Repete ontem” (subiu hoje, aposta que sobe amanhã): {pct(REPEAT_YESTERDAY)}.</li>
            <li>O modelo: {pct(TIME_EVAL.testAcc)}. Perto de uma moeda, e nem bate as regras bobas.</li>
          </ul>
          <p>
            Agora ligue o bug: o retorno de amanhã entra, sem querer, como feature (um{' '}
            <code>shift(-1)</code> no lugar errado). O acerto vai a {pct(LEAK_EVAL.testAcc, 0)}. Isso é{' '}
            <strong>vazamento</strong>: bom demais para ser verdade, sempre é.
          </p>
          <Callout title="Mercado é quase imprevisível">
            <p>
              Se fosse fácil prever, todo mundo faria e a vantagem sumiria. Mesmo um acerto de 52% pode sumir
              com corretagem, impostos e a diferença entre o preço visto e o executado. Nunca opere com
              base só num teste no passado (um <em>backtest</em>): esta aula não é recomendação de
              investimento.
            </p>
          </Callout>
        </>
      }
      figure={figure('Acesos: os blocos do período de teste.', testBlocks(TIME_SPLIT), null)}
      lab={
        <div className="lab">
          <Plot
            s={ZS}
            xd={ZX}
            yd={ZY}
            xTicks={MONTH_TICKS.filter((i) => i >= ZX[0])}
            yTicks={ZY_TICKS}
            fmtX={monthOf}
            xLabel="últimos pregões (teste)"
            yLabel="fechamento (R$)"
            label={`Período de teste; acerto do modelo ${pct(ev.testAcc)}`}
          >
            <path className="curve" d={pathOf(PRICES, ZS, ZX[0])} />
            <TestDots split={TIME_SPLIT} ev={ev} s={ZS} />
          </Plot>
          <div className="row">
            <button type="button" className={bug ? 'button primary' : 'button'} aria-pressed={bug} onClick={() => setBug(!bug)}>
              {bug ? 'Desligar o bug' : 'Ligar o bug: usar o retorno de amanhã'}
            </button>
          </div>
          <div className="readouts">
            <Readout label="sempre sobe" value={pct(ALWAYS_UP)} />
            <Readout label="repete ontem" value={pct(REPEAT_YESTERDAY)} />
            <Readout label={bug ? 'modelo com bug' : 'modelo'} value={pct(ev.testAcc)} tone={modelTone} {...(bug ? { hint: 'vazamento!' } : {})} />
          </div>
          <p className="lab-note">verde: acertou se subiu amanhã · vermelho: errou</p>
        </div>
      }
    />
  );
}

export const lesson9: LessonDef = {
  id: 'prevendo-mercado',
  title: 'Prevendo o movimento do mercado',
  summary: 'Preços de uma ação: retornos, features do passado, teste no futuro, baseline e o vazamento que dá 100%.',
  minutes: 12,
  steps: ['Do preço ao retorno', 'Features só do passado', 'Treino no passado, teste no futuro', 'Baseline e vazamento'],
  quiz: [
    {
      q: 'Por que prever o retorno (a variação) em vez do preço de amanhã?',
      options: [
        'Porque “o preço de amanhã é igual ao de hoje” já erra pouco e não ensina nada; o que importa é se sobe ou cai',
        'Porque o retorno é sempre positivo',
        'Porque o scikit-learn não aceita preços',
        'Porque o preço não varia de um dia para o outro',
      ],
      answer: 0,
      why: 'Preços de dias seguidos são quase iguais, então prever o preço parece ótimo sem prever nada. Ganhar ou perder depende da variação.',
    },
    {
      q: 'Você embaralhou os pregões antes de separar treino e teste e o acerto deu 65%. Qual o problema?',
      options: [
        'Nenhum: 65% é um ótimo resultado',
        'O modelo treinou com dias que vêm depois dos dias de teste: usou o futuro',
        'Faltou padronizar as features',
        'Faltou usar mais features',
      ],
      answer: 1,
      why: 'Em série temporal, o teste tem de vir depois do treino. Embaralhado, os vizinhos no tempo entregam a resposta e o número infla.',
    },
    {
      q: 'Um backtest de “subiu amanhã?” deu 100% de acerto. O que fazer primeiro?',
      options: [
        'Investir todo o dinheiro na estratégia',
        'Trocar para um modelo mais complexo',
        'Procurar vazamento: alguma feature usa informação de amanhã',
        'Aumentar o período de teste para ter certeza do lucro',
      ],
      answer: 2,
      why: 'Acerto perfeito num mercado quase imprevisível é sinal de vazamento, como um shift(-1) que põe o retorno de amanhã nas features.',
    },
  ],
  python: python9,
  challenge: challenge9,
  Body,
};
