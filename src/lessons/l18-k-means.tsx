import { useEffect, useState } from 'react';
import {
  SHOPPERS,
  SHOP_X,
  START_SEEDS,
  bestOf,
  brl,
  elbowK,
  fitScaler,
  inverse,
  kStep,
  pickCenters,
  startState,
  stateInertia,
  summarize,
  transform,
  type KResult,
  type KState,
  type Point,
} from '../data/clusters';
import { Bars } from '../figures/Bars';
import { GroupMark, GroupSym } from '../labs/Groups';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge18, python18 } from './py/l18';
import type { LessonDef } from './types';

/* ---------- dados e contas fixas ---------- */

const N = SHOPPERS.length;
const SC = fitScaler(SHOP_X);
const Z = transform(SC, SHOP_X);
const K_MAX = 6;
/**
 * As melhores soluções para k = 1…K_MAX (50 começos cada) e a de k = 4 sem escala. Calculadas na
 * primeira vez que um passo precisa delas, não na carga do app.
 */
let solved: { BEST: KResult[]; CURVE: number[]; ELBOW: number; RAW4: KResult } | null = null;
function solve() {
  if (!solved) {
    const BEST = Array.from({ length: K_MAX }, (_, i) => bestOf(Z, i + 1));
    /** O mesmo que elbowCurve(Z, K_MAX), sem rodar os K-means de novo. */
    const CURVE = BEST.map((r) => r.inertia);
    solved = { BEST, CURVE, ELBOW: elbowK(CURVE), RAW4: bestOf(SHOP_X, 4) };
  }
  return solved;
}
const AVG_TICKET = SHOP_X.reduce((s, r) => s + (r[1] ?? 0), 0) / N;
const HIST_COLS = 18;
const startFrom = (idx: number) => startState(pickCenters(Z, 4, START_SEEDS[idx] ?? 23));
const FIRST = startFrom(0);

const XD: [number, number] = [0, 30];
const YD: [number, number] = [0, 700];
const S = makeScale(XD, YD);

const num = (v: number, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const toPlot = (centers: Point[]) => inverse(SC, centers);

function Scatter({ labels, centers, lines, label }: { labels: number[] | null; centers?: Point[]; lines?: boolean; label: string }) {
  return (
    <Plot
      s={S}
      xd={XD}
      yd={YD}
      xTicks={[0, 10, 20, 30]}
      yTicks={[0, 200, 400, 600]}
      fmtY={brl}
      xLabel="pedidos por ano"
      yLabel="ticket médio"
      label={label}
    >
      {lines && labels && centers
        ? SHOP_X.map((p, i) => {
            const c = centers[labels[i] ?? 0];
            return c ? <line key={`l${i}`} className="residual" x1={S.x(p[0] ?? 0)} y1={S.y(p[1] ?? 0)} x2={S.x(c[0] ?? 0)} y2={S.y(c[1] ?? 0)} /> : null;
          })
        : null}
      {SHOP_X.map((p, i) => (
        <GroupMark key={i} g={labels ? (labels[i] ?? -1) : -1} x={S.x(p[0] ?? 0)} y={S.y(p[1] ?? 0)} />
      ))}
      {centers?.map((c, k) => (
        <g key={`c${k}`}>
          <GroupMark g={k} x={S.x(c[0] ?? 0)} y={S.y(c[1] ?? 0)} r={7} />
          <path className="dir" d={`M${S.x(c[0] ?? 0) - 10} ${S.y(c[1] ?? 0)}h20M${S.x(c[0] ?? 0)} ${S.y(c[1] ?? 0) - 10}v20`} />
        </g>
      ))}
    </Plot>
  );
}

const describeShopper = (i: number) => {
  const s = SHOPPERS[i];
  return s ? `cliente ${i + 1} · ${s.orders} pedidos por ano · ticket ${brl(s.ticket)}` : '';
};

function Body({ step }: { step: number }) {
  const [guess, setGuess] = useState(3);
  const [seedIdx, setSeedIdx] = useState(0);
  const [st, setSt] = useState<KState>(FIRST);
  const [hist, setHist] = useState<number[]>(() => [stateInertia(Z, FIRST)]);
  const [running, setRunning] = useState(false);
  const [k, setK] = useState(2);
  const [scaled, setScaled] = useState(true);

  const one = () => {
    const n = kStep(Z, st);
    if (n === st) return;
    setSt(n);
    setHist((h) => [...h, stateInertia(Z, n)]);
  };
  const restart = (idx: number) => {
    const s0 = startFrom(idx);
    setRunning(false);
    setSeedIdx(idx);
    setSt(s0);
    setHist([stateInertia(Z, s0)]);
  };

  useEffect(() => {
    if (!running) return;
    if (st.done) {
      setRunning(false);
      return;
    }
    const id = setTimeout(() => {
      const n = kStep(Z, st);
      if (n === st) return;
      setSt(n);
      setHist((h) => [...h, stateInertia(Z, n)]);
    }, 260);
    return () => clearTimeout(id);
  }, [running, st]);
  // Trocar de passo para a animação (o corpo é o mesmo entre passos da aula).
  useEffect(() => setRunning(false), [step]);

  if (step === 0) {
    return (
      <StepLayout
        text={
          <>
            <p>
              Até aqui toda base tinha uma <strong>coluna de resposta</strong>: o preço do apartamento,
              “deu match?” (aula 04), “pagou a fatura em dia?” (aula 07). O modelo aprendia olhando a
              resposta certa. Isso é aprendizado <em>supervisionado</em>.
            </p>
            <p>
              Agora uma loja online quer mandar campanhas diferentes para tipos diferentes de cliente. Ela
              tem {N} clientes com duas colunas: <strong>pedidos por ano</strong> e <strong>ticket médio</strong>{' '}
              em R$. E só. Ninguém disse quais tipos existem, nem quantos: <strong>não há rótulo</strong>.
            </p>
            <p>
              Achar grupos assim, só pela semelhança, é aprendizado <strong>não supervisionado</strong>. O
              algoritmo mais usado para isso é o <strong>K-means</strong>.
            </p>
            <p className="muted">Olhe o gráfico. Quantos grupos você enxerga?</p>
          </>
        }
        figure={
          <Bars
            label={`Os ${N} clientes; a altura é quantos pedidos cada um fez no ano`}
            caption={`Altura: pedidos por ano. Acesos: ticket acima da média (${brl(AVG_TICKET)}). Nenhum bloco diz o grupo.`}
            rows={6}
            cols={10}
            maxH={30}
            scale={2.6}
            heights={SHOPPERS.map((s) => 2 + s.orders)}
            hi={SHOPPERS.flatMap((s, i) => (s.ticket > AVG_TICKET ? [i] : []))}
            describe={describeShopper}
          />
        }
        lab={
          <div className="lab">
            <Scatter labels={null} label={`Os ${N} clientes por pedidos por ano e ticket médio, todos da mesma cor: sem rótulo`} />
            <div className="controls">
              <span className="lab-note">Quantos grupos você vê?</span>
              <div className="segmented small" role="group" aria-label="Quantos grupos você vê?">
                {[2, 3, 4, 5, 6].map((g) => (
                  <button key={g} type="button" aria-pressed={guess === g} onClick={() => setGuess(g)}>
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <div className="readouts">
              <Readout label="clientes" value={String(N)} />
              <Readout label="colunas" value="2" hint="pedidos e ticket" />
              <Readout label="rótulos" value="nenhum" tone="pressured" hint="ninguém disse os grupos" />
            </div>
            <p className="lab-note">
              Seu palpite: {guess} grupos. Não existe resposta no gabarito; no passo 3 a própria inércia vai
              sugerir um número.
            </p>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const { CURVE } = solve();
    const inert = stateInertia(Z, st);
    const centers = toPlot(st.centers);
    const local = st.done && inert > (CURVE[3] ?? 0) + 1e-6;
    const tone: Tone = st.done ? (local ? 'critical' : 'healthy') : 'ok';
    const maxH = Math.max(...hist, 1e-9);
    return (
      <StepLayout
        text={
          <>
            <p>
              O K-means começa com <strong>k centros</strong> (aqui, k = 4 clientes sorteados) e repete dois
              movimentos:
            </p>
            <ol>
              <li>
                <strong>Atribuir</strong>: cada cliente entra no grupo do centro mais perto.
              </li>
              <li>
                <strong>Mover</strong>: cada centro vai para a média dos clientes do seu grupo.
              </li>
            </ol>
            <p>
              Para quando ninguém troca de grupo. A nota de um agrupamento é a <strong>inércia</strong>: o
              quanto os clientes estão longe do centro do seu grupo (as linhas tracejadas).
            </p>
            <Formula>inércia = Σ distância(cliente, centro do grupo)²</Formula>
            <p>
              Os dois movimentos só podem baixar a inércia, nunca subir. Mas o fim depende do começo: teste
              “outro começo” e veja um que trava num agrupamento pior.
            </p>
          </>
        }
        figure={
          <Bars
            label="A inércia depois de cada movimento"
            caption={`Cada bloco é a inércia depois de um movimento. Começo ${seedIdx + 1} de ${START_SEEDS.length}.`}
            rows={1}
            cols={HIST_COLS}
            maxH={30}
            scale={1.4}
            heights={Array.from({ length: HIST_COLS }, (_, i) => (i < hist.length ? 2 + (28 * (hist[i] ?? 0)) / maxH : 0.5))}
            hi={hist.length > 1 ? [hist.length - 1] : []}
            mark={Math.min(hist.length - 1, HIST_COLS - 1)}
            describe={(i) => (i < hist.length ? `movimento ${i} · inércia ${num(hist[i] ?? 0, 3)}` : 'ainda não')}
          />
        }
        lab={
          <div className="lab">
            <Scatter
              labels={st.labels}
              centers={centers}
              lines={st.labels !== null}
              label={`Clientes e os 4 centros; inércia ${num(inert, 3)}`}
            />
            <div className="row">
              <button type="button" className="button primary" onClick={one} disabled={st.done || running}>
                {st.next === 'assign' ? 'Um passo: atribuir' : 'Um passo: mover'}
              </button>
              <button type="button" className="button" onClick={() => setRunning(true)} disabled={st.done || running}>
                Rodar até parar
              </button>
              <button type="button" className="button" onClick={() => restart((seedIdx + 1) % START_SEEDS.length)}>
                Outro começo
              </button>
            </div>
            <div className="readouts">
              <Readout label="inércia" value={num(inert, 3)} tone={tone} hint="menor é melhor" />
              <Readout label="movimentos" value={String(st.moves)} />
              <Readout label="próximo" value={st.done ? 'parou' : st.next === 'assign' ? 'atribuir' : 'mover'} />
            </div>
            <p className={`lab-note tone-text-${tone}`}>
              {st.done
                ? local
                  ? `Parou com inércia ${num(inert, 3)}: um começo ruim deixou dois grupos juntos. Por isso o scikit-learn roda vários começos (n_init) e fica com o melhor.`
                  : `Ninguém trocou de grupo: parou com inércia ${num(inert, 3)}.`
                : st.labels === null
                  ? 'Os centros são 4 clientes sorteados. Ninguém tem grupo ainda.'
                  : 'Clique de novo e veja a inércia descer.'}
            </p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const { BEST, CURVE, ELBOW } = solve();
    const r = BEST[k - 1];
    const cs: [number, number] = [0.5, K_MAX + 0.5];
    const cy: [number, number] = [0, 130];
    const ks = makeScale(cs, cy);
    const path = 'M' + CURVE.map((v, i) => `${ks.x(i + 1).toFixed(1)} ${ks.y(v).toFixed(1)}`).join('L');
    const drop = k > 1 ? (CURVE[k - 2] ?? 0) - (CURVE[k - 1] ?? 0) : 0;
    return (
      <StepLayout
        text={
          <>
            <p>
              Quem escolhe o <strong>k</strong> é você: é um hiperparâmetro, como a taxa de aprendizado da
              aula 03. E não dá para escolher pela menor inércia: com um grupo por cliente ela vira zero, e
              isso não serve para nada.
            </p>
            <p>
              O truque é o <strong>método do cotovelo</strong>. Rode o K-means para k = 1, 2, 3… e desenhe a
              inércia. No começo cada grupo novo derruba muito a inércia; depois de um ponto, quase nada. Esse
              ponto, a dobra do braço, é um bom k.
            </p>
            <p className="muted">
              Mova o k. Nesta loja a dobra fica em k = {ELBOW}: dali para frente a queda é menor que 10% da
              inércia inicial.
            </p>
          </>
        }
        figure={
          <Bars
            label="Inércia para cada número de grupos"
            caption={`Altura: inércia com k grupos. Aceso: o cotovelo (k = ${ELBOW}). O ponto é o seu k.`}
            rows={1}
            cols={K_MAX}
            maxH={30}
            scale={2.6}
            heights={CURVE.map((v) => 2 + (28 * v) / (CURVE[0] || 1))}
            hi={[ELBOW - 1]}
            mark={k - 1}
            describe={(i) => `k = ${i + 1} · inércia ${num(CURVE[i] ?? 0, 2)}`}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={ks}
              xd={cs}
              yd={cy}
              xTicks={Array.from({ length: K_MAX }, (_, i) => i + 1)}
              yTicks={[0, 40, 80, 120]}
              xLabel="número de grupos (k)"
              yLabel="inércia"
              label={`Curva do cotovelo; com k = ${k}, inércia ${num(CURVE[k - 1] ?? 0, 2)}`}
            >
              <path className="curve" d={path} />
              {CURVE.map((v, i) => (
                <circle key={i} className={i + 1 === ELBOW ? 'pt hi tone-healthy' : 'pt'} cx={ks.x(i + 1)} cy={ks.y(v)} r={i + 1 === ELBOW ? 4.5 : 2.8} />
              ))}
              <line className="probe" x1={ks.x(k)} x2={ks.x(k)} y1={ks.y(cy[0])} y2={ks.y(cy[1])} />
            </Plot>
            <div className="controls">
              <Slider label="k" value={k} min={1} max={K_MAX} step={1} onChange={setK} display={String(k)} />
            </div>
            <div className="readouts">
              <Readout label="inércia" value={num(CURVE[k - 1] ?? 0, 2)} tone={k === ELBOW ? 'healthy' : 'ok'} />
              <Readout label="queda" value={k > 1 ? num(drop, 2) : '—'} hint={k > 1 ? `de k = ${k - 1} para ${k}` : 'primeiro ponto'} />
            </div>
            <Scatter labels={r?.labels ?? null} centers={r ? toPlot(r.centers) : []} label={`Os clientes divididos em ${k} grupos`} />
          </div>
        }
      />
    );
  }

  const { BEST, RAW4 } = solve();
  const labels = scaled ? (BEST[3]?.labels ?? []) : RAW4.labels;
  const groups = summarize(SHOP_X, labels, 4);
  const centers = groups.map((g) => g.center);
  const names = new Set(groups.map((g) => g.segment.name));
  return (
    <StepLayout
      text={
        <>
          <p>
            O K-means devolve “grupo 0, 1, 2, 3”. Quem dá <strong>nome</strong> é gente: olhe a média de cada
            grupo e compare com a loja. Muitos pedidos e ticket alto são os <strong>VIP</strong>; muitos
            pedidos baratos, os <strong>fiéis do dia a dia</strong>. Cada segmento ganha a sua campanha.
          </p>
          <Callout title="Escala importa (aula 05)">
            <p>
              A distância soma diferenças de pedidos e de reais. Sem padronizar, R$ 10 de ticket pesam como 10
              pedidos por ano, e o ticket manda sozinho: os grupos viram faixas de preço e os ocasionais se
              misturam com os fiéis. Padronize antes (StandardScaler).
            </p>
          </Callout>
          <p className="muted">Desligue a padronização e compare os grupos e os nomes.</p>
        </>
      }
      figure={
        <Bars
          label="Tamanho de cada grupo"
          caption={scaled ? 'Com escala: 4 grupos de 15, um por segmento.' : 'Sem escala: grupos desiguais, cortados pelo ticket.'}
          rows={1}
          cols={4}
          maxH={30}
          scale={2.8}
          heights={groups.map((g) => 2 + g.n)}
          hi={groups.flatMap((g, i) => (groups.findIndex((h) => h.segment.name === g.segment.name) === i ? [i] : []))}
          describe={(i) => {
            const g = groups[i];
            return g ? `grupo ${i} · ${g.n} clientes · ${g.segment.name}` : '';
          }}
        />
      }
      lab={
        <div className="lab">
          <Scatter labels={labels} centers={centers} label={`Os 4 grupos ${scaled ? 'com' : 'sem'} padronização`} />
          <div className="controls">
            <div className="segmented small" role="group" aria-label="Padronizar antes">
              <button type="button" aria-pressed={scaled} onClick={() => setScaled(true)}>
                com escala
              </button>
              <button type="button" aria-pressed={!scaled} onClick={() => setScaled(false)}>
                sem escala
              </button>
            </div>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>grupo</th>
                <th>clientes</th>
                <th>pedidos</th>
                <th>ticket</th>
                <th className="label-col">segmento → campanha</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g, i) => (
                <tr key={i}>
                  <td>
                    <GroupSym g={i} /> {i}
                  </td>
                  <td className="num">{g.n}</td>
                  <td className="num">{num(g.center[0] ?? 0, 1)}</td>
                  <td className="num">{brl(g.center[1] ?? 0)}</td>
                  <td className="label-col">
                    {g.segment.name} → {g.segment.campaign}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={`lab-note tone-text-${names.size === 4 ? 'healthy' : 'critical'}`}>
            {names.size === 4
              ? 'Quatro segmentos diferentes, cada um com a sua campanha.'
              : `Só ${names.size} segmentos distintos: dois grupos ganharam o mesmo nome, e os pedidos quase não contaram.`}
          </p>
        </div>
      }
    />
  );
}

export const lesson18: LessonDef = {
  id: 'k-means',
  title: 'K-means',
  summary: 'Segmentar clientes de uma loja online sem rótulo: centros, atribuir e mover, inércia, cotovelo e nomes para os grupos.',
  minutes: 11,
  steps: ['Sem rótulo', 'Centros, atribuir e mover', 'Quantos grupos?', 'Dar nome aos grupos'],
  quiz: [
    {
      q: 'O que diferencia o K-means das aulas anteriores (regressão, árvore, logística)?',
      options: [
        'Ele precisa de mais dados de treino',
        'Não há rótulo: ninguém diz a resposta, ele agrupa os clientes pela semelhança',
        'Ele só funciona com texto',
        'Ele sempre acha o número certo de grupos sozinho',
      ],
      answer: 1,
      why: 'É aprendizado não supervisionado: sem coluna de resposta. O K-means acha grupos de pontos próximos; o número de grupos e os nomes vêm de você.',
    },
    {
      q: 'Num passo de “mover”, o que acontece com cada centro?',
      options: [
        'Vai para o cliente mais distante do grupo',
        'Fica parado até o fim',
        'Vai para a média dos clientes do seu grupo',
        'É sorteado de novo',
      ],
      answer: 2,
      why: 'A média é o ponto que deixa a soma das distâncias² do grupo menor. Por isso mover nunca aumenta a inércia, nem atribuir.',
    },
    {
      q: 'A inércia com k = 60 (um grupo por cliente) é zero. Por que não usar k = 60?',
      options: [
        'Porque cada cliente vira o seu próprio grupo e não sobra segmento nenhum para a campanha',
        'Porque o K-means não aceita k maior que 10',
        'Porque a inércia ficaria negativa',
        'Porque k = 60 demora para convergir',
      ],
      answer: 0,
      why: 'Inércia sempre cai com mais grupos. Escolhemos o k no cotovelo, onde mais um grupo quase não ajuda, e que ainda faça sentido para o negócio.',
    },
  ],
  python: python18,
  challenge: challenge18,
  Body,
};
