import { useEffect, useState } from 'react';
import { fmt } from '../data/apartments';
import {
  activate,
  activationSlope,
  ATTACH_NET,
  ATTACH_X,
  ATTACH_Y,
  ATTACHMENT_EMAILS,
  attachNet,
  bestSingleNeuron,
  countCorrect,
  EMAIL_X,
  EMAIL_Y,
  EMAILS,
  GRID_VALUES,
  neuronZ,
  sigmoid,
  trainNeuron,
  type Activation,
} from '../data/neural';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge10, python10 } from './py/l10';
import type { LessonDef } from './types';

const N = EMAILS.length;
const SPAMS = EMAIL_Y.reduce((s, v) => s + v, 0);
const START_W = [0.5, 1, -1];
const START_B = -1;
const LR = 0.1;
const MAX_EPOCHS = 300;
const FIT = trainNeuron(EMAIL_X, EMAIL_Y, MAX_EPOCHS, LR);
const BEST_ONE = bestSingleNeuron(ATTACH_X, ATTACH_Y, GRID_VALUES);

const signed = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fmt(Math.abs(v), d)}`;
const accTone = (c: number, n: number): Tone => (c === n ? 'healthy' : c >= n - 2 ? 'pressured' : 'critical');

/* As três ativações desenhadas de −6 a 6. */
const AZ: [number, number] = [-6, 6];
const AY: [number, number] = [-0.25, 2];
const AS = makeScale(AZ, AY);
const ZS = Array.from({ length: 121 }, (_, i) => AZ[0] + ((AZ[1] - AZ[0]) * i) / 120);
const ACTS: { key: Activation; label: string }[] = [
  { key: 'step', label: 'Degrau' },
  { key: 'sigmoid', label: 'Sigmoide' },
  { key: 'relu', label: 'ReLU' },
];
const actPath = (k: Activation) =>
  ZS.reduce((d, z, i) => {
    const y = Math.min(AY[1], activate(k, z));
    // O degrau tem um salto em z = 0: começa outro trecho em vez de ligar 0 a 1.
    const jump = k === 'step' && i > 0 && (ZS[i - 1] ?? 0) < 0 && z >= 0;
    return `${d}${i === 0 || jump ? 'M' : 'L'}${AS.x(z).toFixed(1)} ${AS.y(y).toFixed(1)}`;
  }, '');
const SAMPLE_Z = Array.from({ length: 13 }, (_, i) => -6 + i);

/* Log-loss por época, no passo 3. */
const LX: [number, number] = [0, MAX_EPOCHS];
const LY: [number, number] = [0, 0.75];
const LS = makeScale(LX, LY);
const LOSS_PATH = 'M' + FIT.history.map((h, e) => `${LS.x(e).toFixed(1)} ${LS.y(h.loss).toFixed(1)}`).join('L');

/* O caso do anexo, no passo 4. */
const QD: [number, number] = [-0.45, 1.45];
const QS = makeScale(QD, QD);
/** Dois e-mails por canto: um pouco para cada lado, para não se sobreporem. */
const offset = (i: number) => (i % 2 === 0 ? -0.09 : 0.09);

/** O trecho da reta w1·x + w2·y + b = 0 dentro do quadro, ou null se não passa por ele. */
function lineInBox(w1: number, w2: number, b: number, d: [number, number]): [number, number, number, number] | null {
  const pts: [number, number][] = [];
  const inside = (v: number) => v >= d[0] - 1e-9 && v <= d[1] + 1e-9;
  if (Math.abs(w2) > 1e-9) {
    for (const x of d) {
      const y = -(w1 * x + b) / w2;
      if (inside(y)) pts.push([x, y]);
    }
  }
  if (Math.abs(w1) > 1e-9) {
    for (const y of d) {
      const x = -(w2 * y + b) / w1;
      if (inside(x)) pts.push([x, y]);
    }
  }
  const a = pts[0];
  const z = pts.find((p) => Math.abs(p[0] - (a?.[0] ?? 0)) + Math.abs(p[1] - (a?.[1] ?? 0)) > 1e-6);
  return a && z ? [a[0], a[1], z[0], z[1]] : null;
}

function EmailTable({ w, b, probs }: { w: number[]; b: number; probs?: number[] }) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>e-mail</th>
          <th>links</th>
          <th>isca</th>
          <th>contato</th>
          <th>{probs ? 'P(spam)' : 'z'}</th>
          <th className="label-col">decisão</th>
        </tr>
      </thead>
      <tbody>
        {EMAILS.map((e, i) => {
          const z = neuronZ(EMAIL_X[i] ?? [], w, b);
          const p = probs?.[i];
          const spam = p === undefined ? z >= 0 : p >= 0.5;
          const ok = spam === e.spam;
          return (
            <tr key={i} title={`${e.from} · ${e.spam ? 'é spam' : 'não é spam'}`}>
              <td>{e.subject}</td>
              <td className="num">{e.links}</td>
              <td className="num">{e.bait ? 'sim' : '—'}</td>
              <td className="num">{e.contact ? 'sim' : '—'}</td>
              <td className="num">{p === undefined ? signed(z) : `${fmt(p * 100, 0)}%`}</td>
              <td className={`num label-col tone-text-${ok ? 'healthy' : 'critical'}`}>
                {spam ? 'spam' : 'caixa'} {ok ? '✓' : '✗'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Body({ step }: { step: number }) {
  const [w, setW] = useState<number[]>(START_W);
  const [b, setB] = useState(START_B);
  const [act, setAct] = useState<Activation>('sigmoid');
  const [probeZ, setProbeZ] = useState(1);
  const [epoch, setEpoch] = useState(0);
  const [running, setRunning] = useState(0);
  const [xw, setXw] = useState<number[]>([1, 1]);
  const [xb, setXb] = useState(-0.5);
  const [two, setTwo] = useState(false);

  useEffect(() => {
    if (running <= 0) return;
    const id = setTimeout(() => {
      setEpoch((e) => Math.min(MAX_EPOCHS, e + 5));
      setRunning((r) => r - 5);
    }, 30);
    return () => clearTimeout(id);
  }, [running, epoch]);

  const setWi = (i: number, v: number) => setW((old) => old.map((x, j) => (j === i ? v : x)));
  const correct = countCorrect(EMAIL_X, EMAIL_Y, w, b);
  const zs = EMAIL_X.map((x) => neuronZ(x, w, b));

  const emailFigure = (caption: string, heights: number[], hi: number[]) => (
    <Bars
      label="Os 16 e-mails da caixa de entrada: um bloco por e-mail"
      caption={caption}
      rows={2}
      cols={8}
      maxH={30}
      scale={2}
      heights={heights}
      hi={hi}
      describe={(i) => {
        const e = EMAILS[i];
        return e ? `${e.subject} · ${e.from} · ${e.spam ? 'spam' : 'não é spam'}` : '';
      }}
    />
  );

  if (step === 0) {
    const sliders = [
      { label: 'w links', i: 0 },
      { label: 'w isca', i: 1 },
      { label: 'w contato', i: 2 },
    ];
    return (
      <StepLayout
        text={
          <>
            <p>
              Todo e-mail que chega no Gmail passa por um filtro que decide: <strong>caixa de entrada ou
              spam?</strong> Vamos montar um filtro assim com a peça básica de toda rede neural: o{' '}
              <strong>neurônio</strong>.
            </p>
            <p>
              Ele olha três features de cada e-mail: o nº de links, se o texto tem “grátis”, “pix” ou
              “urgente” (a <em>isca</em>) e se o remetente está nos seus contatos. Multiplica cada uma por um{' '}
              <strong>peso</strong>, soma tudo e soma o <strong>viés</strong>:
            </p>
            <Formula>z = w₁·links + w₂·isca + w₃·contato + b → spam se z ≥ 0</Formula>
            <p>
              Peso positivo empurra para o spam; negativo, para a caixa de entrada. O viés diz o quanto o
              filtro desconfia antes de olhar qualquer coisa. Mexa nos pesos: dá para acertar os {N}?
            </p>
          </>
        }
        figure={emailFigure(
          `Mais alto = z maior. Acesos: os ${zs.filter((z) => z >= 0).length} que vão para o spam.`,
          zs.map((z) => 2 + Math.min(28, Math.max(0, (z + 8) * 1.75))),
          zs.flatMap((z, i) => (z >= 0 ? [i] : [])),
        )}
        lab={
          <div className="lab">
            <div className="controls">
              {sliders.map((s) => (
                <Slider key={s.i} label={s.label} value={w[s.i] ?? 0} min={-10} max={5} step={0.1} onChange={(v) => setWi(s.i, v)} display={fmt(w[s.i] ?? 0, 1)} />
              ))}
              <Slider label="viés b" value={b} min={-5} max={5} step={0.1} onChange={setB} display={fmt(b, 1)} />
            </div>
            <div className="readouts">
              <Readout label="acertos" value={`${correct} de ${N}`} tone={accTone(correct, N)} />
              <Readout label="spam de verdade" value={String(SPAMS)} />
            </div>
            <EmailTable w={w} b={b} />
            <p className="lab-note">Passe o mouse num e-mail para ver o remetente. Isca = “grátis”, “pix” ou “urgente”.</p>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const f = activate(act, probeZ);
    const slope = activationSlope(act, probeZ);
    return (
      <StepLayout
        text={
          <>
            <p>
              O “spam se z ≥ 0” é uma <strong>função de ativação</strong>: o que o neurônio faz com a soma
              antes de responder. Há três famosas:
            </p>
            <ul>
              <li>
                <strong>Degrau</strong>: 0 ou 1, sem meio-termo. Um e-mail com z = 0,1 (quase na dúvida) e
                outro com z = 5 (spam descarado) dão a mesma resposta.
              </li>
              <li>
                <strong>Sigmoide</strong>: a curva em S da aula 6. Responde com uma probabilidade, e cada
                mexida no peso muda um pouco a saída.
              </li>
              <li>
                <strong>ReLU</strong>: max(0, z). Zero ou a própria soma. É a mais usada nas camadas
                escondidas das redes de hoje: simples e rápida.
              </li>
            </ul>
            <p>
              Por que suave importa: para aprender, o computador pergunta “se eu mexer um pouquinho no peso,
              melhora?”. No degrau a inclinação é zero quase em todo lugar: a resposta é sempre “nada muda”.
            </p>
          </>
        }
        figure={
          <Bars
            label={`A ativação ${act} amostrada de z = −6 a 6`}
            caption={`${ACTS.find((a) => a.key === act)?.label ?? ''}: um bloco por valor de z, de −6 a 6.`}
            rows={1}
            cols={SAMPLE_Z.length}
            maxH={30}
            scale={1.95}
            heights={SAMPLE_Z.map((z) => 1.5 + 14 * Math.min(2, activate(act, z)))}
            mark={Math.round(probeZ) + 6}
            describe={(i) => `z ${SAMPLE_Z[i] ?? 0} · saída ${fmt(activate(act, SAMPLE_Z[i] ?? 0), 2)}`}
          />
        }
        lab={
          <div className="lab">
            <div className="segmented" role="tablist" aria-label="Ativação">
              {ACTS.map((a) => (
                <button key={a.key} type="button" role="tab" aria-selected={act === a.key} onClick={() => setAct(a.key)}>
                  {a.label}
                </button>
              ))}
            </div>
            <Plot
              s={AS}
              xd={AZ}
              yd={AY}
              xTicks={[-6, -4, -2, 0, 2, 4, 6]}
              yTicks={[0, 0.5, 1, 1.5, 2]}
              fmtY={(v) => fmt(v, 1)}
              xLabel="z (soma ponderada + viés)"
              yLabel="saída"
              label={`Degrau, sigmoide e ReLU; em z ${fmt(probeZ, 1)}, a ${act} dá ${fmt(f, 2)}`}
              onPointer={(px) => setProbeZ(Math.round(Math.min(6, Math.max(-6, AS.ix(px))) * 10) / 10)}
            >
              {ACTS.filter((a) => a.key !== act).map((a) => (
                <path key={a.key} className="curve ghost-line" d={actPath(a.key)} />
              ))}
              <path className="curve" d={actPath(act)} />
              <line className="probe" x1={AS.x(probeZ)} x2={AS.x(probeZ)} y1={AS.y(AY[0])} y2={AS.y(AY[1])} />
              <circle className="pt hi" cx={AS.x(probeZ)} cy={AS.y(Math.min(AY[1], f))} r={4.5} />
            </Plot>
            <div className="controls">
              <Slider label="z" value={probeZ} min={-6} max={6} step={0.1} onChange={setProbeZ} display={fmt(probeZ, 1)} />
            </div>
            <div className="readouts">
              <Readout label="saída" value={fmt(f, 3)} />
              <Readout
                label="inclinação"
                value={fmt(slope, 3)}
                tone={slope === 0 ? 'critical' : 'ok'}
                hint={slope === 0 ? 'mexer não muda nada' : 'dá para saber o lado'}
              />
            </div>
            <p className="lab-note">Linha cheia: a ativação escolhida. Tracejadas: as outras duas.</p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const fit = trainNeuron(EMAIL_X, EMAIL_Y, epoch, LR);
    const h = FIT.history[epoch] ?? { loss: 0, correct: 0 };
    const probs = EMAIL_X.map((x) => sigmoid(neuronZ(x, fit.w, fit.b)));
    const done = epoch >= MAX_EPOCHS;
    return (
      <StepLayout
        text={
          <>
            <p>
              Um neurônio com sigmoide é <strong>a regressão logística da aula 6</strong>, com outro nome: a
              soma ponderada vira uma probabilidade, P(spam) = σ(z).
            </p>
            <p>
              E treinar é o de sempre: medir o <strong>log-loss</strong> e descer o gradiente (aula 3). A
              cada <em>época</em> o neurônio olha os {N} e-mails e dá um passo em cada peso:
            </p>
            <Formula>w ← w − η · média( (p − y) · x )</Formula>
            <p>
              Ninguém escolhe os pesos: eles saem dos exemplos. Veja o peso de “remetente nos contatos”
              ficar bem negativo sozinho: quem você conhece quase nunca manda spam.
            </p>
          </>
        }
        figure={emailFigure(
          `Altura = P(spam) na época ${epoch}. Acesos: os que ele manda para o spam.`,
          probs.map((p) => 2 + 28 * p),
          probs.flatMap((p, i) => (p >= 0.5 ? [i] : [])),
        )}
        lab={
          <div className="lab">
            <Plot
              s={LS}
              xd={LX}
              yd={LY}
              xTicks={[0, 50, 100, 150, 200, 250, 300]}
              yTicks={[0, 0.25, 0.5, 0.75]}
              fmtY={(v) => fmt(v, 2)}
              xLabel="época"
              yLabel="log-loss"
              label={`Log-loss do neurônio por época; na época ${epoch}, ${fmt(h.loss, 3)}`}
            >
              <path className="curve ghost-line" d={LOSS_PATH} />
              <path
                className="curve"
                d={'M' + FIT.history.slice(0, epoch + 1).map((r, e) => `${LS.x(e).toFixed(1)} ${LS.y(r.loss).toFixed(1)}`).join('L')}
              />
              <circle className={`pt hi tone-${h.correct === N ? 'healthy' : 'ok'}`} cx={LS.x(epoch)} cy={LS.y(h.loss)} r={4.5} />
            </Plot>
            <div className="row">
              <button type="button" className="button primary" disabled={running > 0 || done} onClick={() => setEpoch((e) => Math.min(MAX_EPOCHS, e + 1))}>
                Uma época
              </button>
              <button type="button" className="button" disabled={running > 0 || done} onClick={() => setRunning(100)}>
                Treinar 100 épocas
              </button>
              <button type="button" className="button" onClick={() => { setRunning(0); setEpoch(0); }}>
                Reiniciar
              </button>
            </div>
            <div className="readouts">
              <Readout label="época" value={String(epoch)} hint={`η = ${fmt(LR, 1)}`} />
              <Readout label="log-loss" value={fmt(h.loss, 3)} />
              <Readout label="acertos" value={`${h.correct} de ${N}`} tone={accTone(h.correct, N)} />
            </div>
            <p className="lab-note num">
              w links {fmt(fit.w[0] ?? 0, 3)} · w isca {fmt(fit.w[1] ?? 0, 3)} · w contato {fmt(fit.w[2] ?? 0, 3)} · b {fmt(fit.b, 3)}
            </p>
            <div className="row">
              <button
                type="button"
                className="button"
                disabled={epoch === 0}
                onClick={() => {
                  setW(fit.w.map((v) => Math.round(v * 10) / 10));
                  setB(Math.round(fit.b * 10) / 10);
                }}
              >
                Levar estes pesos para o passo 1
              </button>
            </div>
          </div>
        }
      />
    );
  }

  const oneCorrect = countCorrect(ATTACH_X, ATTACH_Y, xw, xb);
  const decide = (x: number[]) => (two ? attachNet(x).out : neuronZ(x, xw, xb) >= 0 ? 1 : 0);
  const right = ATTACH_X.map((x, i) => decide(x) === ATTACH_Y[i]);
  const nRight = right.filter(Boolean).length;
  const lines = two
    ? ATTACH_NET.hidden.map((n) => lineInBox(n.w[0] ?? 0, n.w[1] ?? 0, n.b, QD))
    : [lineInBox(xw[0] ?? 0, xw[1] ?? 0, xb, QD)];
  return (
    <StepLayout
      text={
        <>
          <p>
            Agora um caso da vida real que engana um neurônio só. Golpistas mandam anexo sem falar dele
            (“Olá” + <em>fatura.zip</em>) ou falam de um anexo que não existe (“segue seu boleto em anexo”,
            mas é só um link). Já e-mail de verdade ou fala do anexo e manda, ou não fala e não manda.
          </p>
          <p>
            Spam é quando as duas coisas <strong>não combinam</strong>. Um neurônio desenha uma reta só, e
            nenhuma reta deixa os dois cantos de spam de um lado e os dois de e-mail bom do outro. Uma busca
            em {(GRID_VALUES.length ** 3).toLocaleString('pt-BR')} combinações de pesos não passa de{' '}
            <strong>{BEST_ONE.correct} de {ATTACH_X.length}</strong>.
          </p>
          <p>
            A saída: <strong>dois neurônios</strong>, um para “anexo calado”, outro para “anexo prometido”, e um
            terceiro em cima que diz spam se qualquer um acender. Isso já é uma <strong>rede neural</strong>:
            neurônios em camadas.
          </p>
          <Callout title="O que vem a seguir">
            <p>
              Aqui escolhemos os pesos à mão. Na próxima aula, a rede descobre sozinha com o
              backpropagation.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label="Os 8 e-mails do caso do anexo"
          caption={`Acesos: os ${8 - nRight} que o filtro erra.`}
          rows={2}
          cols={4}
          maxH={26}
          scale={2.4}
          heights={ATTACHMENT_EMAILS.map((e) => (e.spam ? 22 : 6))}
          hi={right.flatMap((r, i) => (r ? [] : [i]))}
          describe={(i) => {
            const e = ATTACHMENT_EMAILS[i];
            return e ? `${e.subject} · ${e.note} · ${e.spam ? 'spam' : 'não é spam'}` : '';
          }}
        />
      }
      lab={
        <div className="lab">
          <div className="segmented" role="tablist" aria-label="Filtro">
            <button type="button" role="tab" aria-selected={!two} onClick={() => setTwo(false)}>
              Um neurônio
            </button>
            <button type="button" role="tab" aria-selected={two} onClick={() => setTwo(true)}>
              Dois + um em cima
            </button>
          </div>
          <Plot
            s={QS}
            xd={QD}
            yd={QD}
            xTicks={[0, 1]}
            yTicks={[0, 1]}
            fmtX={(v) => (v ? 'tem' : 'não tem')}
            fmtY={(v) => (v ? 'fala' : 'não')}
            xLabel="tem anexo?"
            yLabel="fala de anexo?"
            label={`Os 8 e-mails do caso do anexo; o filtro acerta ${nRight} de 8`}
          >
            {lines.map((l, k) =>
              l ? <line key={k} className="fit-line" x1={QS.x(l[0])} y1={QS.y(l[1])} x2={QS.x(l[2])} y2={QS.y(l[3])} /> : null,
            )}
            {ATTACH_X.map((x, i) => (
              <circle
                key={i}
                className={`pt hi tone-${ATTACH_Y[i] ? 'critical' : 'healthy'}`}
                cx={QS.x((x[0] ?? 0) + offset(i))}
                cy={QS.y((x[1] ?? 0) + offset(i + 1))}
                r={right[i] ? 4.5 : 7}
              />
            ))}
          </Plot>
          {two ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>e-mail</th>
                  <th>anexo</th>
                  <th>fala</th>
                  <th>calado</th>
                  <th>prometido</th>
                  <th className="label-col">saída</th>
                </tr>
              </thead>
              <tbody>
                {ATTACHMENT_EMAILS.map((e, i) => {
                  const r = attachNet(ATTACH_X[i] ?? []);
                  return (
                    <tr key={i} title={e.note}>
                      <td>{e.subject}</td>
                      <td className="num">{e.attached}</td>
                      <td className="num">{e.mentions}</td>
                      <td className="num">{r.h[0]}</td>
                      <td className="num">{r.h[1]}</td>
                      <td className={`num label-col tone-text-${right[i] ? 'healthy' : 'critical'}`}>{r.out ? 'spam' : 'caixa'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="controls">
              <Slider label="w anexo" value={xw[0] ?? 0} min={-3} max={3} step={0.25} onChange={(v) => setXw([v, xw[1] ?? 0])} display={fmt(xw[0] ?? 0, 2)} />
              <Slider label="w fala" value={xw[1] ?? 0} min={-3} max={3} step={0.25} onChange={(v) => setXw([xw[0] ?? 0, v])} display={fmt(xw[1] ?? 0, 2)} />
              <Slider label="viés b" value={xb} min={-3} max={3} step={0.25} onChange={setXb} display={fmt(xb, 2)} />
            </div>
          )}
          <div className="readouts">
            <Readout label="acertos" value={`${two ? nRight : oneCorrect} de 8`} tone={accTone(two ? nRight : oneCorrect, 8)} />
            <Readout label="melhor com um neurônio" value={`${BEST_ONE.correct} de 8`} hint="busca em grade" />
          </div>
          <p className="lab-note">
            Vermelho: spam; verde: e-mail bom. Os pontos grandes são os que o filtro erra.
            {two ? ' Cada reta é um neurônio escondido; o de cima junta os dois.' : ''}
          </p>
        </div>
      }
    />
  );
}

export const lesson10: LessonDef = {
  id: 'neuronio',
  title: 'O neurônio',
  summary: 'Um filtro de spam com um neurônio: soma ponderada, viés, ativação e o limite de uma reta só.',
  minutes: 11,
  steps: ['Soma ponderada', 'Ativação', 'É a regressão logística', 'O limite de um neurônio'],
  quiz: [
    {
      q: 'No filtro de spam, o peso de “remetente nos contatos” ficou bem negativo. O que isso quer dizer?',
      options: [
        'Que e-mails de contatos têm mais chance de ser spam',
        'Que vir de um contato empurra o e-mail para a caixa de entrada',
        'Que essa feature não importa',
        'Que o viés está errado',
      ],
      answer: 1,
      why: 'Peso negativo diminui z quando a feature vale 1: o e-mail fica mais longe de “spam se z ≥ 0”.',
    },
    {
      q: 'Por que redes neurais usam ativações suaves (sigmoide, ReLU) em vez do degrau?',
      options: [
        'Porque o degrau é mais lento de calcular',
        'Porque o degrau só funciona com três features',
        'Porque com o degrau a inclinação é zero: mexer um pouco no peso não diz para que lado melhorar',
        'Porque a sigmoide sempre acerta mais',
      ],
      answer: 2,
      why: 'Treinar é seguir a inclinação do erro (o gradiente). No degrau ela é zero quase em todo lugar, então o gradiente descendente fica cego.',
    },
    {
      q: 'Spam quando “tem anexo” e “fala de anexo” não combinam. Por que um neurônio só não resolve?',
      options: [
        'Porque faltam exemplos de treino',
        'Porque um neurônio separa os e-mails com uma reta, e nenhuma reta separa esses dois cantos dos outros dois',
        'Porque o viés teria de ser maior que 3',
        'Porque a sigmoide não aceita features 0 ou 1',
      ],
      answer: 1,
      why: 'A fronteira de um neurônio é w₁·x₁ + w₂·x₂ + b = 0, uma reta. Esse caso precisa de duas retas, ou seja, uma camada escondida.',
    },
  ],
  python: python10,
  challenge: challenge10,
  Body,
};
