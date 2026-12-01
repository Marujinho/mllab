import { useEffect, useState } from 'react';
import { fmt } from '../data/apartments';
import {
  CHURN_TRAIN,
  CHURN_TRAIN_N,
  CHURN_VAL,
  churnGrid,
  createTrainer,
  earlyStopping,
  SUBSCRIBERS,
  TRAIN_SEED,
  type EpochRecord,
  type Mlp,
  type Trainer,
} from '../data/neural';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge12, python12 } from './py/l12';
import type { LessonDef } from './types';

interface Config {
  hidden: number;
  lr: number;
  batch: number;
}

const START: Config = { hidden: 8, lr: 0.3, batch: 10 };
const HIDDEN = [1, 2, 4, 8, 16, 32];
const RATES = [0.01, 0.1, 0.3, 1, 30];
const BATCHES = [
  { v: 1, label: '1 cliente' },
  { v: 10, label: '10 clientes' },
  { v: 0, label: `todos (${CHURN_TRAIN_N})` },
];
const MAX_EPOCHS = 600;
const PATIENCE = 30;
/** Épocas por quadro da animação: cada quadro fica em poucos milissegundos. */
const PER_FRAME = 4;
const CHURNED = SUBSCRIBERS.filter((s) => s.churn).length;

const pct = (v: number) => `${fmt(v * 100, 0)}%`;
const f3 = (v: number) => fmt(v, 3);
// Com a paciência, a 'melhor época' e a rede dela são as que a parada antecipada devolveria.
const make = (c: Config) => createTrainer({ ...c, seed: TRAIN_SEED, patience: PATIENCE });
const stepsPerEpoch = (batch: number) => (batch <= 0 ? 1 : Math.ceil(CHURN_TRAIN_N / batch));

/* A região de decisão: horas por semana × meses de assinatura. */
const RX: [number, number] = [0, 20];
const RY: [number, number] = [0, 36];
const RS = makeScale(RX, RY);
const GC = 20;
const GR = 18;
const CW = RS.x(RX[1] / GC) - RS.x(0);
const CH = RS.y(0) - RS.y(RY[1] / GR);

/* As curvas de erro por época. */
const EX: [number, number] = [0, MAX_EPOCHS];
const EY: [number, number] = [0.25, 0.8];
const ES = makeScale(EX, EY);
const curve = (h: readonly EpochRecord[], pick: (r: EpochRecord) => number) =>
  h.length === 0
    ? ''
    : 'M' + h.map((r) => `${ES.x(r.epoch).toFixed(1)} ${ES.y(Math.min(EY[1], Math.max(EY[0], pick(r)))).toFixed(1)}`).join('L');

function Region({ net, label }: { net: Mlp; label: string }) {
  const cells = churnGrid(net, GC, GR);
  return (
    <Plot
      s={RS}
      xd={RX}
      yd={RY}
      xTicks={[0, 5, 10, 15, 20]}
      yTicks={[0, 12, 24, 36]}
      xLabel="horas por semana"
      yLabel="meses de assinatura"
      label={label}
    >
      {cells.map((c, i) => (
        <rect
          key={i}
          className={`pt hi tone-${c.p >= 0.5 ? 'critical' : 'healthy'}`}
          x={RS.x(c.hours) - CW / 2}
          y={RS.y(c.months) - CH / 2}
          width={CW}
          height={CH}
          opacity={0.08 + 0.3 * Math.abs(c.p - 0.5) * 2}
        />
      ))}
      {CHURN_TRAIN.map((s, i) => (
        <circle key={i} className={`pt hi tone-${s.churn ? 'critical' : 'healthy'}`} cx={RS.x(s.hours)} cy={RS.y(s.months)} r={3.2} />
      ))}
    </Plot>
  );
}

function Segmented<T extends number>({ label, value, options, onPick, show }: { label: string; value: T; options: readonly T[]; onPick: (v: T) => void; show: (v: T) => string }) {
  return (
    <div className="segmented small" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onPick(o)}>
          {show(o)}
        </button>
      ))}
    </div>
  );
}

function Body({ step }: { step: number }) {
  const [cfg, setCfg] = useState<Config>(START);
  const [trainer, setTrainer] = useState<Trainer>(() => make(START));
  const [running, setRunning] = useState(0);
  const [, setTick] = useState(0);
  const [showBest, setShowBest] = useState(false);

  const h = trainer.history;
  const epoch = h.length - 1;
  const last = h[epoch];
  const done = trainer.diverged || epoch >= MAX_EPOCHS;

  useEffect(() => {
    if (running <= 0) return;
    if (trainer.diverged || trainer.history.length - 1 >= MAX_EPOCHS) {
      setRunning(0);
      return;
    }
    const id = setTimeout(() => {
      const k = Math.min(PER_FRAME, running, MAX_EPOCHS - (trainer.history.length - 1));
      trainer.run(k);
      setRunning((r) => r - k);
      setTick((t) => t + 1);
    }, 25);
    return () => clearTimeout(id);
  }, [running, trainer]);

  const change = (next: Partial<Config>) => {
    const c = { ...cfg, ...next };
    setCfg(c);
    setTrainer(make(c));
    setRunning(0);
    setShowBest(false);
  };
  const reset = () => change({});
  const trainFor = (k: number) => setRunning(Math.max(0, Math.min(k, MAX_EPOCHS - epoch)));

  const status: { tone: Tone; text: string } = trainer.diverged
    ? { tone: 'critical', text: `Divergiu na época ${epoch + 1}: os pesos explodiram. Diminua η e reinicie.` }
    : epoch === 0
      ? { tone: 'ok', text: 'Pesos sorteados: a rede ainda chuta.' }
      : epoch >= MAX_EPOCHS
        ? { tone: 'ok', text: `Chegou a ${MAX_EPOCHS} épocas.` }
        : { tone: 'ok', text: running > 0 ? 'Treinando…' : 'Pausado.' };

  const es = earlyStopping(
    h.map((r) => r.val),
    PATIENCE,
  );
  const bestRec = h[trainer.best.epoch];
  const shown = showBest ? trainer.best.net : trainer.net;
  const coarse = churnGrid(shown, 10, 6);

  const figure = (caption: string) => (
    <Bars
      label="A região de decisão em blocos: horas por semana (colunas) × meses de assinatura (fileiras)"
      caption={caption}
      rows={6}
      cols={10}
      maxH={26}
      scale={1.45}
      heights={coarse.map((c) => 1.5 + 24 * c.p)}
      hi={coarse.flatMap((c, i) => (c.p >= 0.5 ? [i] : []))}
      describe={(i) => {
        const c = coarse[i];
        return c ? `${fmt(c.hours, 0)} h por semana · ${fmt(c.months, 0)} meses · P(cancela) ${pct(c.p)}` : '';
      }}
    />
  );
  const figCaption = `Altura = P(cancela) na época ${showBest ? trainer.best.epoch : epoch}. Acesos: onde a rede diz “vai cancelar”.`;

  const trainButtons = (k: number) => (
    <div className="row">
      <button type="button" className="button primary" disabled={running > 0 || done} onClick={() => trainFor(k)}>
        Treinar {k} épocas
      </button>
      <button type="button" className="button" disabled={running <= 0} onClick={() => setRunning(0)}>
        Pausar
      </button>
      <button type="button" className="button" onClick={reset}>
        Reiniciar
      </button>
    </div>
  );

  const note = <p className={`lab-note tone-text-${status.tone}`}>{status.text}</p>;
  const value = (v: number | undefined, f: (x: number) => string) => (v === undefined || trainer.diverged ? '—' : f(v));

  const lossPlot = (withStop: boolean) => (
    <Plot
      s={ES}
      xd={EX}
      yd={EY}
      xTicks={[0, 100, 200, 300, 400, 500, 600]}
      yTicks={[0.3, 0.4, 0.5, 0.6, 0.7, 0.8]}
      fmtY={(v) => fmt(v, 1)}
      xLabel="época"
      yLabel="erro (log-loss)"
      label={`Erro de treino e de validação por época; na época ${epoch}, treino ${value(last?.train, f3)} e validação ${value(last?.val, f3)}`}
    >
      <path className="curve" d={curve(h, (r) => r.train)} />
      <path className="curve ghost-line" d={curve(h, (r) => r.val)} />
      {withStop && epoch > 0 ? (
        <>
          <line className="probe" x1={ES.x(trainer.best.epoch)} x2={ES.x(trainer.best.epoch)} y1={ES.y(EY[0])} y2={ES.y(EY[1])} />
          {bestRec ? <circle className="pt hi tone-healthy" cx={ES.x(bestRec.epoch)} cy={ES.y(Math.min(EY[1], Math.max(EY[0], bestRec.val)))} r={4.5} /> : null}
          {es.stop !== null ? (
            <text className="tick" x={ES.x(es.stop) + 4} y={ES.y(EY[1]) + 10}>
              parou aqui
            </text>
          ) : null}
          {es.stop !== null ? <line className="ghost-line" x1={ES.x(es.stop)} x2={ES.x(es.stop)} y1={ES.y(EY[0])} y2={ES.y(EY[1])} /> : null}
        </>
      ) : null}
    </Plot>
  );

  if (step === 0) {
    return (
      <StepLayout
        text={
          <>
            <p>
              Um streaming, tipo Netflix, quer saber quem vai <strong>cancelar</strong> para oferecer um desconto
              antes. Temos {SUBSCRIBERS.length} clientes simulados ({CHURNED} cancelaram): horas assistidas por semana
              e meses de assinatura. Cancela quem quase não assiste, e o novato que maratonou a série e foi embora:
              duas regiões, fronteira curva.
            </p>
            <p>
              A rede tem 2 entradas, uma camada escondida com ReLU e uma saída sigmoide: P(cancela). Treina com o
              backprop da aula anterior, mas em <strong>mini-lotes</strong>: cada passo olha só alguns clientes.
            </p>
            <ul>
              <li>
                <strong>Época</strong>: uma passada por todos os {CHURN_TRAIN_N} clientes de treino, embaralhados.
              </li>
              <li>
                <strong>Lote de 10</strong>: {stepsPerEpoch(10)} passos por época. Lote de 1: {CHURN_TRAIN_N} passos
                rápidos e barulhentos. Lote com todos: 1 passo firme, mas lento.
              </li>
            </ul>
          </>
        }
        figure={figure(figCaption)}
        lab={
          <div className="lab">
            <Region net={trainer.net} label={`Região de decisão da rede na época ${epoch}; vermelho: vai cancelar`} />
            <Segmented label="Tamanho do lote" value={cfg.batch} options={BATCHES.map((b) => b.v)} onPick={(v) => change({ batch: v })} show={(v) => BATCHES.find((b) => b.v === v)?.label ?? ''} />
            {trainButtons(50)}
            <div className="readouts">
              <Readout label="época" value={String(epoch)} />
              <Readout label="passos" value={String(epoch * stepsPerEpoch(cfg.batch))} hint="de gradiente" />
              <Readout label="erro treino" value={value(last?.train, f3)} />
              <Readout label="acerto treino" value={value(last?.trainAcc, pct)} />
            </div>
            {note}
            <p className="lab-note">Pontos: os {CHURN_TRAIN_N} clientes de treino (vermelho cancelou, verde ficou). Fundo: o que a rede prevê.</p>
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
            <p>Dois botões que você vai girar em toda rede que treinar:</p>
            <ul>
              <li>
                <strong>Neurônios escondidos</strong>: cada um é uma “reta” que a rede pode dobrar e combinar. Com 1 ou
                2, a fronteira mal se curva e a rede quase só chuta “ninguém cancela”. Com 8, ela pega as duas regiões.
              </li>
              <li>
                <strong>Taxa de aprendizado η</strong>, como na aula 3: pequena demais, quase não sai do lugar;
                grande demais, os passos explodem e o treino <strong>diverge</strong>.
              </li>
            </ul>
            <Formula>peso ← peso − η · média do gradiente no lote</Formula>
            <p className="muted">Teste 1, 2 e 8 neurônios; depois η = 0,01 e η = 30.</p>
          </>
        }
        figure={figure(figCaption)}
        lab={
          <div className="lab">
            <Region net={trainer.net} label={`Região de decisão com ${cfg.hidden} neurônios e η ${fmt(cfg.lr, 2)} na época ${epoch}`} />
            <Segmented label="Neurônios escondidos" value={cfg.hidden} options={HIDDEN} onPick={(v) => change({ hidden: v })} show={(v) => `${v} n.`} />
            <Segmented label="Taxa de aprendizado" value={cfg.lr} options={RATES} onPick={(v) => change({ lr: v })} show={(v) => `η ${fmt(v, v < 0.1 ? 2 : 1)}`} />
            {trainButtons(100)}
            <div className="readouts">
              <Readout label="época" value={String(epoch)} />
              <Readout label="erro treino" value={value(last?.train, f3)} tone={trainer.diverged ? 'critical' : 'ok'} />
              <Readout label="acerto validação" value={value(last?.valAcc, pct)} hint={`${CHURN_VAL.length} clientes novos`} />
            </div>
            {note}
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const gap = last ? last.val - last.train : 0;
    return (
      <StepLayout
        text={
          <>
            <p>
              Separamos {CHURN_VAL.length} clientes que a rede <strong>nunca vê</strong> no treino: a{' '}
              <strong>validação</strong>. É o teste da aula 1, usado durante o treino.
            </p>
            <p>
              O erro de treino só cai. O de validação cai, para e depois <strong>sobe</strong>: a rede começou a
              decorar os clientes que fogem do padrão (quem cancelou porque mudou de país, por exemplo). É o{' '}
              <strong>overfitting</strong> da aula 7, agora em épocas.
            </p>
            <p>
              Quanto mais neurônios e mais épocas, mais espaço para decorar. Compare 4 e 32 neurônios até {MAX_EPOCHS}{' '}
              épocas.
            </p>
          </>
        }
        figure={figure(figCaption)}
        lab={
          <div className="lab">
            {lossPlot(false)}
            <Segmented label="Neurônios escondidos" value={cfg.hidden} options={HIDDEN} onPick={(v) => change({ hidden: v })} show={(v) => `${v} n.`} />
            {trainButtons(MAX_EPOCHS)}
            <div className="readouts">
              <Readout label="época" value={String(epoch)} />
              <Readout label="erro treino" value={value(last?.train, f3)} />
              <Readout label="erro validação" value={value(last?.val, f3)} tone={!trainer.diverged && gap > 0.1 ? 'critical' : 'ok'} hint={`diferença ${value(gap, f3)}`} />
            </div>
            <p className="lab-note">Linha cheia: treino. Tracejada: validação.</p>
            {note}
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
            A defesa mais simples: <strong>parada antecipada</strong> (early stopping). Durante o treino, guarde a
            rede da época com o menor erro de validação. Se passarem {PATIENCE} épocas (a <em>paciência</em>) sem bater
            esse recorde, pare e use a rede guardada.
          </p>
          <p>
            É uma linha no scikit-learn: <code>MLPClassifier(early_stopping=True)</code>. No Python deste passo, uma rede
            assim aprende a ler dígitos escritos à mão e acerta mais de 90% no teste.
          </p>
          <Callout title="O que vem depois">
            <p>
              Para imagens, redes <strong>convolucionais</strong> (CNN); para texto, <strong>transformers</strong>, a base
              dos modelos de linguagem. Treinadas fora do navegador, com PyTorch e GPU. Mas é tudo isto: soma ponderada,
              ativação, backprop e gradiente descendente.
            </p>
          </Callout>
        </>
      }
      figure={figure(figCaption)}
      lab={
        <div className="lab">
          {lossPlot(true)}
          <Segmented label="Neurônios escondidos" value={cfg.hidden} options={HIDDEN} onPick={(v) => change({ hidden: v })} show={(v) => `${v} n.`} />
          {trainButtons(MAX_EPOCHS)}
          <div className="segmented small" role="tablist" aria-label="Qual rede">
            <button type="button" role="tab" aria-selected={!showBest} onClick={() => setShowBest(false)}>
              Rede da última época
            </button>
            <button type="button" role="tab" aria-selected={showBest} onClick={() => setShowBest(true)}>
              Rede da melhor época
            </button>
          </div>
          <div className="readouts">
            <Readout label="melhor época" value={String(trainer.best.epoch)} hint={es.stop !== null ? `pararia na ${es.stop}` : `paciência ${PATIENCE}`} />
            <Readout label="erro val. na melhor" value={value(bestRec?.val, f3)} tone="healthy" hint={`acerto ${value(bestRec?.valAcc, pct)}`} />
            <Readout label="erro val. na última" value={value(last?.val, f3)} hint={`acerto ${value(last?.valAcc, pct)}`} />
          </div>
          <Region net={shown} label={`Região de decisão da rede da ${showBest ? 'melhor' : 'última'} época`} />
          <p className="lab-note">O erro de validação sobe antes do acerto cair: a rede passa a errar com muita certeza.</p>
          {note}
        </div>
      }
    />
  );
}

export const lesson12: LessonDef = {
  id: 'treinando-rede',
  title: 'Treinando uma rede',
  summary: 'Quem vai cancelar o streaming? Épocas, mini-lotes, taxa de aprendizado, overfitting e parada antecipada.',
  minutes: 12,
  steps: ['Épocas e mini-lotes', 'Neurônios e taxa', 'Treino vs. validação', 'Parada antecipada'],
  quiz: [
    {
      q: 'Com 80 clientes de treino e lotes de 10, quantos passos de gradiente a rede dá em uma época?',
      options: ['1', '8', '10', '80'],
      answer: 1,
      why: 'Uma época passa por todos os 80 clientes; em lotes de 10, são 80 ÷ 10 = 8 passos.',
    },
    {
      q: 'O erro de treino continua caindo, mas o de validação começou a subir. O que está acontecendo?',
      options: [
        'A taxa de aprendizado está pequena demais',
        'A rede está decorando o treino: overfitting',
        'Faltam neurônios',
        'O treino divergiu',
      ],
      answer: 1,
      why: 'Validação subindo com treino caindo é o sinal clássico de overfitting: a rede acerta cada vez mais o que já viu e erra mais o que é novo.',
    },
    {
      q: 'Na parada antecipada, qual rede você entrega no fim?',
      options: [
        'A da última época treinada',
        'A da época com o menor erro de treino',
        'A da época com o menor erro de validação',
        'A da primeira época',
      ],
      answer: 2,
      why: 'A validação faz o papel de dados novos; a rede guardada é a que foi melhor neles, não a que decorou mais o treino.',
    },
  ],
  python: python12,
  challenge: challenge12,
  Body,
};
