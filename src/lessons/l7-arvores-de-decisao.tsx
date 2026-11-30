import { useState } from 'react';
import {
  FEATURES,
  TEST,
  TRAIN,
  bestSplit,
  buildTree,
  candidateCuts,
  depthCurve,
  explain,
  featureInfo,
  gini,
  leaves,
  rule,
  scoreSplit,
  treeLines,
  type Customer,
  type Feature,
  type Leaf,
  type Side,
  type Tree,
} from '../data/credit';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge7, python7 } from './py/l7';
import type { LessonDef } from './types';

/** Escala da figura isométrica para a grade caber no quadro (cerca de 280 de largura). */
const fitScale = (rows: number, cols: number) => Math.min(3.2, 280 / ((cols * 16 + rows * 16 + 16) * Math.SQRT1_2));

const N_TRAIN = TRAIN.length;
const GRID_COLS = 13;
const GRID_ROWS = Math.ceil(N_TRAIN / GRID_COLS);
const MAX_DEPTH = 6;
const CURVE = depthCurve(MAX_DEPTH);
const BEST_DEPTH = CURVE.reduce((k, p, i) => (p.test > (CURVE[k]?.test ?? 0) ? i : k), 0);
const ROOT = bestSplit(TRAIN);
const ROOT_GINI = gini(TRAIN.map((r) => r.paid));
const SHORT: Record<Feature, string> = { income: 'renda', debt: 'dívida', late: 'atrasos', age: 'idade' };
const EXPLAIN_TREE = buildTree(TRAIN, BEST_DEPTH);

const cutsOf = (f: Feature) => candidateCuts(TRAIN.map((r) => r[f]));
const nearestCut = (f: Feature, v: number) => {
  const cuts = cutsOf(f);
  return cuts.reduce((k, c, i) => (Math.abs(c - v) < Math.abs((cuts[k] ?? 0) - v) ? i : k), 0);
};
const START: { f: Feature; v: number } = { f: 'income', v: 3000 };

const pct = (v: number) => `${Math.round(v * 100)}%`;
const fmt3 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const verdict = (s: Side) => (s.yes * 2 > s.n ? 'aprova' : 'nega');

/** Espalha os pontos na vertical para não se sobreporem. */
const jitter = (i: number) => (((i * 37) % 11) / 10 - 0.5) * 0.2;

function leafList(t: Tree): Leaf[] {
  return t.kind === 'leaf' ? [t] : [...leafList(t.left), ...leafList(t.right)];
}

function Body({ step }: { step: number }) {
  const [feature, setFeature] = useState<Feature>(START.f);
  const [cutIdx, setCutIdx] = useState(() => nearestCut(START.f, START.v));
  const [maxDepth, setMaxDepth] = useState(1);
  const [who, setWho] = useState<Omit<Customer, 'paid'>>({ income: 4500, debt: 45, late: 0, age: 31 });

  const info = featureInfo(feature);
  const cuts = cutsOf(feature);
  const cut = cuts[Math.min(cutIdx, cuts.length - 1)] ?? 0;
  const sc = scoreSplit(TRAIN, feature, cut);
  const leftOk = verdict(sc.left) === 'aprova';
  const rightOk = verdict(sc.right) === 'aprova';
  const correctOf = (r: Customer) => (r[feature] > cut ? rightOk : leftOk) === r.paid;

  const pickFeature = (f: Feature) => {
    setFeature(f);
    setCutIdx(Math.floor(cutsOf(f).length / 2));
  };

  const values = TRAIN.map((r) => r[feature]);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.06 || 1;
  const xd: [number, number] = [lo - pad, hi + pad];
  const yd: [number, number] = [0, 1];
  const s = makeScale(xd, yd);

  const strip = (
    <Plot
      s={s}
      xd={xd}
      yd={yd}
      xTicks={[lo, (lo + hi) / 2, hi].map((v) => Math.round(v))}
      yTicks={[]}
      fmtX={info.show}
      xLabel={info.label}
      yLabel="pagou em dia?"
      label={`Clientes do treino por ${info.label}; corte em ${info.show(cut)}`}
    >
      <text className="tick" x={s.x(xd[0]) + 4} y={s.y(0.88)}>
        sim
      </text>
      <text className="tick" x={s.x(xd[0]) + 4} y={s.y(0.12)}>
        não
      </text>
      <line className="probe" x1={s.x(cut)} x2={s.x(cut)} y1={s.y(0)} y2={s.y(1)} />
      <text className="tick" x={s.x(cut) - 4} y={s.y(0.97)} textAnchor="end">
        {verdict(sc.left)}
      </text>
      <text className="tick" x={s.x(cut) + 4} y={s.y(0.97)}>
        {verdict(sc.right)}
      </text>
      {TRAIN.map((r, i) => (
        <circle
          key={i}
          className={`pt hi tone-${r.paid ? 'healthy' : 'critical'}`}
          cx={s.x(r[feature])}
          cy={s.y((r.paid ? 0.7 : 0.3) + jitter(i))}
          r={3.6}
        />
      ))}
    </Plot>
  );

  const picker = (
    <div className="controls">
      <div className="segmented small" role="group" aria-label="Pergunta sobre">
        {FEATURES.map((f) => (
          <button key={f.key} type="button" aria-pressed={feature === f.key} onClick={() => pickFeature(f.key)}>
            {f.label}
          </button>
        ))}
      </div>
      <Slider
        label="corte"
        value={Math.min(cutIdx, cuts.length - 1)}
        min={0}
        max={cuts.length - 1}
        step={1}
        onChange={setCutIdx}
        display={info.show(cut)}
      />
    </div>
  );

  const sides = (withGini: boolean) => (
    <div className="readouts">
      <Readout
        label={`≤ ${info.show(cut)}`}
        value={`${sc.left.yes} de ${sc.left.n}`}
        hint={withGini ? `Gini ${fmt3(sc.left.gini)}` : `pagaram → ${verdict(sc.left)}`}
      />
      <Readout
        label={`> ${info.show(cut)}`}
        value={`${sc.right.yes} de ${sc.right.n}`}
        hint={withGini ? `Gini ${fmt3(sc.right.gini)}` : `pagaram → ${verdict(sc.right)}`}
      />
      {withGini ? (
        <Readout
          label="Gini ponderado"
          value={fmt3(sc.weighted)}
          tone={ROOT && sc.weighted <= ROOT.weighted + 1e-12 ? 'healthy' : 'ok'}
          hint="menor é melhor"
        />
      ) : (
        <Readout
          label="acertos"
          value={`${sc.correct} de ${N_TRAIN}`}
          tone={sc.correct / N_TRAIN >= 0.75 ? 'healthy' : sc.correct / N_TRAIN >= 0.65 ? 'pressured' : 'critical'}
          hint={pct(sc.correct / N_TRAIN)}
        />
      )}
    </div>
  );

  const describeCustomer = (i: number) => {
    const r = TRAIN[i];
    return r
      ? `cliente ${i + 1} · ${info.label} ${info.show(r[feature])} · ${r.paid ? 'pagou' : 'não pagou'}`
      : '';
  };

  if (step === 0) {
    const heights = TRAIN.map((r) => 3 + (26 * (r[feature] - lo)) / (hi - lo || 1));
    const right = TRAIN.flatMap((r, i) => (correctOf(r) ? [i] : []));
    const wrong = TRAIN.flatMap((r, i) => (correctOf(r) ? [] : [i]));
    return (
      <StepLayout
        text={
          <>
            <p>
              Um banco digital (dados simulados, como os de um banco tipo Nubank) precisa decidir:{' '}
              <strong>aprovar ou não</strong> um cartão de crédito? Temos {N_TRAIN} clientes antigos
              com renda, quanto da renda já vai para dívidas, atrasos nos últimos 12 meses, idade e se{' '}
              <strong>pagaram a fatura em dia</strong>.
            </p>
            <p>
              Uma árvore de decisão decide como um analista: com <strong>perguntas de sim ou não</strong>.
              “A renda é maior que R$ 3.000?” separa os clientes em dois grupos, e cada grupo responde
              com a sua maioria.
            </p>
            <p className="muted">
              Escolha a feature e mova o corte. Qual pergunta, sozinha, acerta mais clientes?
            </p>
          </>
        }
        figure={
          <Bars
            label={`Os ${N_TRAIN} clientes do treino; a altura é a ${info.label}`}
            caption="Acesos: os clientes que a pergunta acerta. Apagados: os que ela erra."
            rows={GRID_ROWS}
            cols={GRID_COLS}
            maxH={30}
            scale={fitScale(GRID_ROWS, GRID_COLS)}
            heights={heights}
            hi={right}
            lo={wrong}
            describe={describeCustomer}
          />
        }
        lab={
          <div className="lab">
            {strip}
            {picker}
            {sides(false)}
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const scores = cuts.map((c) => scoreSplit(TRAIN, feature, c).weighted);
    const gmin = Math.min(...scores);
    const gmax = Math.max(...scores);
    const best = scores.indexOf(gmin);
    return (
      <StepLayout
        text={
          <>
            <p>
              “Acertar mais” é uma medida grosseira. A árvore usa a <strong>impureza de Gini</strong>:
              o quanto um grupo está misturado. Grupo só de bons pagadores: Gini 0. Meio a meio: 0,5.
            </p>
            <Formula>
              Gini = 1 − p² − (1 − p)²
              <br />
              ponderado = (n₁·G₁ + n₂·G₂) / n
            </Formula>
            <p>
              (p é a fração que pagou em dia.) O algoritmo, chamado <strong>CART</strong>, testa{' '}
              <strong>todos os cortes de todas as features</strong> e fica com o de menor Gini
              ponderado. Sem intuição, só força bruta: com {N_TRAIN} clientes são poucas contas.
            </p>
            <p className="muted">A figura mostra o Gini de cada corte possível da feature escolhida.</p>
          </>
        }
        figure={
          <Bars
            label={`Gini ponderado de cada corte de ${info.label}`}
            caption="Altura = Gini do corte (mais baixo é melhor). Aceso: o melhor; o ponto é o seu."
            rows={1}
            cols={cuts.length}
            maxH={28}
            scale={fitScale(1, cuts.length)}
            heights={scores.map((g) => 2 + (26 * (g - gmin)) / (gmax - gmin || 1))}
            hi={[best]}
            mark={Math.min(cutIdx, cuts.length - 1)}
            describe={(i) => `${info.label} > ${info.show(cuts[i] ?? 0)} · Gini ${fmt3(scores[i] ?? 0)}`}
          />
        }
        lab={
          <div className="lab">
            {strip}
            {picker}
            {sides(true)}
            <div className="row">
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  if (!ROOT) return;
                  setFeature(ROOT.feature);
                  setCutIdx(nearestCut(ROOT.feature, ROOT.threshold));
                }}
              >
                Testar todos os cortes
              </button>
            </div>
            {ROOT ? (
              <p className="lab-note num">
                melhor de todas: {rule(ROOT.feature, ROOT.threshold, true)} · Gini {fmt3(ROOT.weighted)} (sem pergunta
                nenhuma: {fmt3(ROOT_GINI)})
              </p>
            ) : null}
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const tree = buildTree(TRAIN, maxDepth);
    const point = CURVE[maxDepth] ?? { depth: maxDepth, train: 0, test: 0 };
    const dx: [number, number] = [0, MAX_DEPTH];
    const dy: [number, number] = [0.3, 1];
    const ds = makeScale(dx, dy);
    const trainPath = 'M' + CURVE.map((p) => `${ds.x(p.depth).toFixed(1)} ${ds.y(p.train).toFixed(1)}`).join('L');
    const cols = CURVE.length;
    return (
      <StepLayout
        text={
          <>
            <p>
              Depois da primeira pergunta, a árvore faz o mesmo em cada grupo, e de novo, e de novo. A{' '}
              <strong>profundidade</strong> é quantas perguntas seguidas ela pode fazer; as pontas,
              onde a decisão sai, são as <strong>folhas</strong>.
            </p>
            <p>
              Sem limite, a árvore cresce até cada folha ter um cliente só: acerta 100% do treino. Mas
              aí ela decorou exceções (“o cliente de R$ 10.000 e 23 anos que não pagou”) que não se
              repetem. É o <strong>overfitting</strong>: veja o acerto no teste cair.
            </p>
            <p className="muted">
              Mova a profundidade. A linha cheia é o treino; a tracejada, os {TEST.length} clientes de teste.
            </p>
          </>
        }
        figure={
          <Bars
            label="Acerto por profundidade: fileira de trás, treino; da frente, teste"
            caption={`Profundidade ${maxDepth}. O ponto marca o melhor acerto no teste.`}
            rows={2}
            cols={cols}
            maxH={30}
            scale={fitScale(2, cols)}
            heights={[...CURVE.map((p) => 2 + 28 * p.train), ...CURVE.map((p) => 2 + 28 * p.test)]}
            hi={[maxDepth, cols + maxDepth]}
            mark={cols + BEST_DEPTH}
            describe={(i) => {
              const p = CURVE[i % cols];
              return p ? `profundidade ${p.depth} · ${i < cols ? 'treino' : 'teste'} ${pct(i < cols ? p.train : p.test)}` : '';
            }}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={ds}
              xd={dx}
              yd={dy}
              xTicks={CURVE.map((p) => p.depth)}
              yTicks={[0.4, 0.6, 0.8, 1]}
              fmtY={pct}
              xLabel="profundidade"
              yLabel="acerto"
              label={`Acerto no treino e no teste por profundidade; na profundidade ${maxDepth}, treino ${pct(point.train)} e teste ${pct(point.test)}`}
            >
              <path className="curve" d={trainPath} />
              {CURVE.slice(1).map((p, i) => {
                const q = CURVE[i] ?? p;
                return <line key={i} className="ghost-line" x1={ds.x(q.depth)} y1={ds.y(q.test)} x2={ds.x(p.depth)} y2={ds.y(p.test)} />;
              })}
              {CURVE.map((p) => (
                <g key={p.depth}>
                  <circle className="pt" cx={ds.x(p.depth)} cy={ds.y(p.train)} r={2.6} />
                  <circle className="pt dim" cx={ds.x(p.depth)} cy={ds.y(p.test)} r={2.6} />
                </g>
              ))}
              <line className="probe" x1={ds.x(maxDepth)} x2={ds.x(maxDepth)} y1={ds.y(dy[0])} y2={ds.y(dy[1])} />
              <circle className="pt hi" cx={ds.x(maxDepth)} cy={ds.y(point.train)} r={4.5} />
              <circle
                className={`pt hi tone-${maxDepth === BEST_DEPTH ? 'healthy' : 'critical'}`}
                cx={ds.x(maxDepth)}
                cy={ds.y(point.test)}
                r={4.5}
              />
            </Plot>
            <div className="controls">
              <Slider label="prof." value={maxDepth} min={0} max={MAX_DEPTH} step={1} onChange={setMaxDepth} display={String(maxDepth)} />
            </div>
            <div className="readouts">
              <Readout label="treino" value={pct(point.train)} />
              <Readout
                label="teste"
                value={pct(point.test)}
                tone={maxDepth === BEST_DEPTH ? 'healthy' : point.test < point.train - 0.2 ? 'critical' : 'pressured'}
              />
              <Readout label="folhas" value={String(leaves(tree))} />
            </div>
            <pre className="code-out">{treeLines(tree).join('\n')}</pre>
          </div>
        }
      />
    );
  }

  const path = explain(EXPLAIN_TREE, who);
  const leafs = leafList(EXPLAIN_TREE);
  const reasons = path.steps.map((p) => rule(p.feature, p.threshold, p.above)).join(' e ');
  const setField = (k: keyof Omit<Customer, 'paid'>) => (v: number) => setWho({ ...who, [k]: v });
  const tone: Tone = path.approve ? 'healthy' : 'critical';
  return (
    <StepLayout
      text={
        <>
          <p>
            Com a árvore de profundidade {BEST_DEPTH} (a que foi melhor no teste), um pedido novo desce
            pergunta por pergunta até uma folha. A decisão vem com o <strong>motivo</strong>, em
            português: “{path.approve ? 'aprovado' : 'negado'} porque {reasons}”.
          </p>
          <p>
            Bancos gostam disso. O cliente pode pedir revisão de uma decisão automática (a LGPD garante
            esse direito), e o analista precisa explicar. Um modelo que é uma lista de regras é{' '}
            <strong>explicável</strong>; mil árvores somadas, ou uma rede neural, não são.
          </p>
          <Callout title="Justiça">
            <p>
              Gênero, raça ou religião não entram como feature. Mas não basta tirá-los: o bairro ou o
              CEP podem carregar a mesma informação por tabela. Isso é um <em>proxy</em>. Confira se a
              taxa de aprovação muda entre grupos antes de usar o modelo.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label="As folhas da árvore; a altura é quantos clientes do treino caíram em cada uma"
          caption="Acesas: folhas que aprovam. O ponto é a folha do pedido novo."
          rows={1}
          cols={leafs.length}
          maxH={30}
          scale={fitScale(1, leafs.length)}
          heights={leafs.map((l) => 3 + (27 * l.n) / N_TRAIN)}
          hi={leafs.flatMap((l, i) => (l.yes * 2 > l.n ? [i] : []))}
          mark={leafs.indexOf(path.leaf)}
          describe={(i) => {
            const l = leafs[i];
            return l ? `folha ${i + 1} · ${l.yes} de ${l.n} pagaram · ${l.yes * 2 > l.n ? 'aprova' : 'nega'}` : '';
          }}
        />
      }
      lab={
        <div className="lab">
          <div className="controls">
            {FEATURES.map((f) => (
              <Slider
                key={f.key}
                label={SHORT[f.key]}
                value={who[f.key]}
                min={f.min}
                max={f.max}
                step={f.step}
                onChange={setField(f.key)}
                display={f.show(who[f.key])}
              />
            ))}
          </div>
          <ol className="sort-list">
            {path.steps.map((p, i) => (
              <li key={i}>
                <span>
                  {featureInfo(p.feature).label} &gt; {featureInfo(p.feature).show(p.threshold)}?
                </span>
                <span className="num">
                  {featureInfo(p.feature).show(p.value)} → {p.above ? 'sim' : 'não'}
                </span>
              </li>
            ))}
          </ol>
          <div className="readouts">
            <Readout label="decisão" value={path.approve ? 'aprovado' : 'negado'} tone={tone} hint={`folha: ${path.leaf.yes} de ${path.leaf.n} pagaram`} />
          </div>
          <p className={`lab-note tone-text-${tone}`}>
            {path.approve ? 'Aprovado' : 'Negado'} porque {reasons}: nessa folha, {path.leaf.yes} de {path.leaf.n} clientes
            antigos pagaram em dia.
          </p>
        </div>
      }
    />
  );
}

export const lesson7: LessonDef = {
  id: 'arvores-de-decisao',
  title: 'Árvores de decisão',
  summary: 'Aprovar um cartão com perguntas de sim ou não: cortes, impureza de Gini, profundidade e decisões explicáveis.',
  minutes: 12,
  steps: ['Perguntas de sim ou não', 'A melhor pergunta', 'Crescendo a árvore', 'Explicando a decisão'],
  quiz: [
    {
      q: 'O que a impureza de Gini mede num grupo de clientes?',
      options: [
        'A renda média do grupo',
        'Quantas perguntas a árvore já fez',
        'O quanto os rótulos estão misturados: 0 se todos pagaram (ou todos não)',
        'A porcentagem de acertos no teste',
      ],
      answer: 2,
      why: 'Gini = 1 − p² − (1 − p)². Grupo puro dá 0; meio a meio dá 0,5. A árvore procura cortes que deixem os grupos puros.',
    },
    {
      q: 'Com profundidade 6, a árvore acerta 100% no treino e 60% no teste. O que aconteceu?',
      options: [
        'Overfitting: ela decorou exceções do treino que não se repetem',
        'Underfitting: a árvore é simples demais',
        'O teste está errado, pois o treino deu 100%',
        'Faltou padronizar as features',
      ],
      answer: 0,
      why: 'Profunda demais, cada folha vira um cliente. Acertar o treino não garante acertar gente nova; por isso escolhemos a profundidade olhando o teste.',
    },
    {
      q: 'O banco tirou a feature “gênero” do modelo. Por que isso pode não bastar para ser justo?',
      options: [
        'Porque árvores sempre usam todas as colunas da base',
        'Porque outras features, como o CEP, podem servir de proxy e carregar a mesma informação',
        'Porque sem gênero a árvore não consegue mais fazer cortes',
        'Basta, sim: sem a coluna o modelo não tem como discriminar',
      ],
      answer: 1,
      why: 'Uma feature correlacionada com o grupo (bairro, CEP, tipo de celular) reproduz o viés. É preciso medir as decisões por grupo.',
    },
  ],
  python: python7,
  challenge: challenge7,
  Body,
};
