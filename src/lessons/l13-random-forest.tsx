import { useMemo, useState } from 'react';
import {
  FOREST_MAX_FEATURES,
  FOREST_SEED,
  FULL_DEPTH,
  GYM_FEATURES,
  GYM_TEST,
  GYM_TRAIN_SIZE,
  X_TEST,
  X_TRAIN,
  Y_TEST,
  Y_TRAIN,
  accuracyOf,
  bootstrap,
  countLeaves,
  featureImportance,
  fitForest,
  forestCurve,
  gymRule,
  majorityVote,
  pickFeatures,
  predictTree,
  singleTree,
  toRow,
  treeText,
  treeVote,
  withoutBlock,
  type Member,
  type MemberFeature,
  type TreeNode,
} from '../data/forest';
import { parkMiller } from '../data/rng';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge13, python13 } from './py/l13';
import type { LessonDef } from './types';

/** Escala da figura isométrica para a grade caber no quadro (cerca de 280 de largura). */
const fitScale = (rows: number, cols: number) => Math.min(3.2, 280 / ((cols * 16 + rows * 16 + 16) * Math.SQRT1_2));

const N_TREES = 60;
const BLOCKS = 10;
const BLOCK = 15;
const N_FEATURES = GYM_FEATURES.length;
const pct = (v: number) => `${Math.round(v * 100)}%`;

interface Model {
  trees: TreeNode[];
  samples: number[][];
  /** Acerto no teste com 1, 2, …, 60 árvores. */
  curve: number[];
  single: TreeNode;
  singleAcc: number;
  /** A mesma árvore treinada sem um bloco de 15 clientes, para cada bloco. */
  versions: { tree: TreeNode; acc: number }[];
  importance: number[];
}

/** Tudo o que a aula treina, calculado uma vez só (cerca de 30 ms) e guardado. */
let cached: Model | null = null;
function getModel(): Model {
  if (cached) return cached;
  const forest = fitForest(X_TRAIN, Y_TRAIN, N_TREES, {
    seed: FOREST_SEED,
    maxFeatures: FOREST_MAX_FEATURES,
    maxDepth: FULL_DEPTH,
  });
  const single = singleTree();
  const accOf = (t: TreeNode) => accuracyOf((x) => treeVote(t, x), X_TEST, Y_TEST);
  cached = {
    trees: forest.trees,
    samples: forest.samples,
    curve: forestCurve(forest.trees, X_TEST, Y_TEST),
    single,
    singleAcc: accOf(single),
    versions: Array.from({ length: BLOCKS }, (_, b) => {
      const tree = singleTree(withoutBlock(b, BLOCK));
      return { tree, acc: accOf(tree) };
    }),
    importance: featureImportance(forest.trees, N_FEATURES),
  };
  return cached;
}

/** Só as primeiras perguntas da árvore, para caber na tela. */
function topLevels(t: TreeNode, d: number): TreeNode {
  if (t.kind === 'leaf' || d === 0) return { kind: 'leaf', n: t.n, value: t.value };
  return { ...t, left: topLevels(t.left, d - 1), right: topLevels(t.right, d - 1) };
}
const showTree = (t: TreeNode) =>
  treeText(topLevels(t, 2), gymRule, (l) => `${pct(l.value)} cancelam (${l.n} clientes)`).join('\n');

/** As features que a raiz da árvore k pôde olhar: o mesmo sorteio da floresta. */
function rootFeatures(k: number): number[] {
  const g = parkMiller(FOREST_SEED + k);
  bootstrap(GYM_TRAIN_SIZE, g);
  return pickFeatures(N_FEATURES, FOREST_MAX_FEATURES, g);
}

const SHORT: Record<MemberFeature, string> = {
  visits: 'visitas',
  months: 'meses',
  fee: 'mensal.',
  classes: 'aulas',
  age: 'idade',
};

function Body({ step }: { step: number }) {
  const model = useMemo(getModel, []);
  const [block, setBlock] = useState(0);
  const [treeK, setTreeK] = useState(1);
  const [nTrees, setNTrees] = useState(1);
  const [client, setClient] = useState(0);
  const [who, setWho] = useState<Omit<Member, 'churn'>>({ visits: 3, months: 2, fee: 199, classes: 0, age: 30 });

  if (step === 0) {
    const v = model.versions[block] ?? { tree: model.single, acc: 0 };
    const accs = model.versions.map((x) => x.acc);
    const lo = Math.min(...accs);
    const hi = Math.max(...accs);
    const xd: [number, number] = [0.5, BLOCKS + 0.5];
    const yd: [number, number] = [0.5, 1];
    const s = makeScale(xd, yd);
    const root = v.tree.kind === 'node' ? gymRule(v.tree.feature, v.tree.threshold, true) : '—';
    return (
      <StepLayout
        text={
          <>
            <p>
              Uma rede de academias (dados simulados) quer saber <strong>quem vai cancelar o plano no
              mês que vem</strong>, para ligar antes e oferecer uma aula experimental. Temos{' '}
              {GYM_TRAIN_SIZE} clientes com visitas no mês, meses de casa, mensalidade, aulas em grupo,
              idade e se cancelaram.
            </p>
            <p>
              A árvore de decisão da aula 07, crescida sem limite, decora o treino. Pior: ela é{' '}
              <strong>instável</strong>. Tire 15 clientes do treino e a árvore muda de cara: outra raiz,
              outras folhas, e o acerto no teste pula de {pct(lo)} a {pct(hi)}.
            </p>
            <p className="muted">Troque os 15 clientes que ficam de fora e veja a árvore mudar.</p>
          </>
        }
        figure={
          <Bars
            label="Acerto no teste de 10 árvores, cada uma treinada sem 15 clientes diferentes"
            caption="Uma barra por versão do treino; a altura é o acerto no teste. Acesa: a versão escolhida."
            rows={1}
            cols={BLOCKS}
            maxH={30}
            scale={fitScale(1, BLOCKS)}
            heights={accs.map((a) => Math.max(2, 2 + 56 * (a - 0.5)))}
            hi={[block]}
            describe={(i) => `sem os clientes ${i * BLOCK + 1}–${i * BLOCK + BLOCK} · teste ${pct(accs[i] ?? 0)}`}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={xd}
              yd={yd}
              xTicks={Array.from({ length: BLOCKS }, (_, i) => i + 1)}
              yTicks={[0.5, 0.6, 0.7, 0.8, 0.9, 1]}
              fmtY={pct}
              xLabel="versão do treino"
              yLabel="acerto no teste"
              label={`Acerto no teste de cada versão; a versão ${block + 1} acerta ${pct(v.acc)}`}
            >
              {accs.map((a, i) => (
                <circle key={i} className={i === block ? 'pt hi' : 'pt dim'} cx={s.x(i + 1)} cy={s.y(a)} r={i === block ? 4.5 : 3} />
              ))}
              <line className="probe" x1={s.x(block + 1)} x2={s.x(block + 1)} y1={s.y(yd[0])} y2={s.y(yd[1])} />
            </Plot>
            <div className="controls">
              <Slider
                label="fora"
                value={block}
                min={0}
                max={BLOCKS - 1}
                step={1}
                onChange={setBlock}
                display={`${block * BLOCK + 1}–${block * BLOCK + BLOCK}`}
              />
            </div>
            <div className="readouts">
              <Readout label="raiz" value={root} />
              <Readout label="folhas" value={String(countLeaves(v.tree))} hint="treino: 100%" />
              <Readout label="teste" value={pct(v.acc)} tone={v.acc >= 0.8 ? 'healthy' : v.acc >= 0.72 ? 'pressured' : 'critical'} />
            </div>
            <pre className="code-out">{showTree(v.tree)}</pre>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const sample = model.samples[treeK - 1] ?? [];
    const times = new Array<number>(GYM_TRAIN_SIZE).fill(0);
    for (const i of sample) times[i] = (times[i] ?? 0) + 1;
    const distinct = times.filter((t) => t > 0).length;
    const feats = rootFeatures(treeK);
    const tree = model.trees[treeK - 1] ?? model.single;
    const hist = [0, 1, 2, 3, 4].map((k) => times.filter((t) => (k === 4 ? t >= 4 : t === k)).length);
    const xd: [number, number] = [-0.6, 4.6];
    const yd: [number, number] = [0, Math.max(60, Math.ceil(Math.max(...hist) / 10) * 10)];
    const s = makeScale(xd, yd);
    return (
      <StepLayout
        text={
          <>
            <p>
              A ideia da <strong>Random Forest</strong> é treinar muitas árvores <em>diferentes</em> e
              deixar os erros de uma compensarem os da outra. Duas sacadas fazem as árvores diferirem:
            </p>
            <p>
              <strong>1. Bootstrap.</strong> Cada árvore treina numa “sacola” de {GYM_TRAIN_SIZE} sorteios{' '}
              <strong>com reposição</strong>: uns clientes vêm repetidos, e cerca de 1/3 fica de fora.
            </p>
            <Formula>chance de ficar fora = (1 − 1/n)ⁿ ≈ 1/e ≈ 37%</Formula>
            <p>
              <strong>2. Sorteio de features.</strong> Em cada pergunta, a árvore só pode olhar{' '}
              {FOREST_MAX_FEATURES} das {N_FEATURES} colunas, sorteadas na hora (√5 ≈ 2, o padrão do
              scikit-learn). Assim, nem toda árvore começa por “visitas”.
            </p>
            <p className="muted">Passe pelas árvores: cada uma tem a sua sacola e a sua raiz.</p>
          </>
        }
        figure={
          <Bars
            label={`Os ${GYM_TRAIN_SIZE} clientes do treino; a altura é quantas vezes cada um caiu na sacola da árvore ${treeK}`}
            caption="Acesos: na sacola (mais alto = repetido). Apagados: ficaram de fora desta árvore."
            rows={10}
            cols={15}
            maxH={24}
            scale={fitScale(10, 15)}
            heights={times.map((t) => Math.min(24, 2 + 6 * t))}
            hi={times.flatMap((t, i) => (t > 0 ? [i] : []))}
            lo={times.flatMap((t, i) => (t === 0 ? [i] : []))}
            describe={(i) => `cliente ${i + 1} · sorteado ${times[i] ?? 0} ${times[i] === 1 ? 'vez' : 'vezes'}`}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={xd}
              yd={yd}
              xTicks={[0, 1, 2, 3, 4]}
              yTicks={[0, 20, 40, 60]}
              fmtX={(k) => (k === 4 ? '4+' : String(k))}
              xLabel="vezes na sacola"
              yLabel="clientes"
              label={`Árvore ${treeK}: ${hist[0]} clientes fora da sacola, ${hist[1]} uma vez, ${hist[2]} duas vezes`}
            >
              {hist.map((c, k) => (
                <g key={k}>
                  <line className="fit-line" x1={s.x(k)} x2={s.x(k)} y1={s.y(0)} y2={s.y(c)} style={{ strokeWidth: 14 }} />
                  <text className="tick" x={s.x(k)} y={s.y(c) - 5} textAnchor="middle">
                    {c}
                  </text>
                </g>
              ))}
            </Plot>
            <div className="controls">
              <Slider label="árvore" value={treeK} min={1} max={N_TREES} step={1} onChange={setTreeK} display={String(treeK)} />
            </div>
            <div className="readouts">
              <Readout label="clientes diferentes" value={`${distinct} de ${GYM_TRAIN_SIZE}`} />
              <Readout label="fora da sacola" value={pct(1 - distinct / GYM_TRAIN_SIZE)} hint="perto de 37%" />
            </div>
            <p className="lab-note">A raiz desta árvore só pôde escolher entre:</p>
            <ul className="chip-list">
              {GYM_FEATURES.map((f, i) => (
                <li key={f.key} className={feats.includes(i) ? 'chip' : 'chip off'}>
                  {f.label}
                </li>
              ))}
            </ul>
            <pre className="code-out">{showTree(tree)}</pre>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const x = X_TEST[client] ?? [];
    const real = Y_TEST[client] ?? 0;
    const votesAll = model.trees.map((t) => treeVote(t, x));
    const yes = votesAll.slice(0, nTrees).reduce((a, b) => a + b, 0);
    const decision = majorityVote(yes, nTrees);
    const acc = model.curve[nTrees - 1] ?? 0;
    const m = GYM_TEST[client];
    const xd: [number, number] = [1, N_TREES];
    const yd: [number, number] = [0.5, 1];
    const s = makeScale(xd, yd);
    const path = 'M' + model.curve.map((a, i) => `${s.x(i + 1).toFixed(1)} ${s.y(a).toFixed(1)}`).join('L');
    const beats = acc >= model.singleAcc;
    return (
      <StepLayout
        text={
          <>
            <p>
              Para prever, cada árvore vota: <strong>cancela</strong> ou <strong>fica</strong>. A
              maioria decide. Uma árvore sozinha erra bastante, mas erra <em>diferente</em> das outras;
              somando os votos, os erros se cancelam e o acerto sobe.
            </p>
            <p>
              Aqui a árvore única acerta {pct(model.singleAcc)} do teste; a floresta de {N_TREES} acerta{' '}
              {pct(model.curve[N_TREES - 1] ?? 0)}. E repare: mais árvores <strong>não</strong> causam
              overfitting. A curva sobe e estabiliza; o custo é só tempo de cálculo.
            </p>
            <p className="muted">
              Mude o número de árvores e escolha um cliente do teste para ver os votos dele.
            </p>
          </>
        }
        figure={
          <Bars
            label={`Os votos das ${N_TREES} árvores para o cliente ${client + 1} do teste`}
            caption={`Uma barra por árvore; a altura é a fração de cancelamento na folha. Acesas: votam “cancela”. Apagadas: fora da floresta de ${nTrees}.`}
            rows={6}
            cols={10}
            maxH={26}
            scale={fitScale(6, 10)}
            heights={model.trees.map((t) => 2 + 24 * predictTree(t, x))}
            hi={votesAll.flatMap((v, i) => (v === 1 && i < nTrees ? [i] : []))}
            lo={votesAll.flatMap((_, i) => (i >= nTrees ? [i] : []))}
            describe={(i) => `árvore ${i + 1} · vota ${votesAll[i] === 1 ? 'cancela' : 'fica'}`}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={xd}
              yd={yd}
              xTicks={[1, 10, 20, 30, 40, 50, 60]}
              yTicks={[0.5, 0.6, 0.7, 0.8, 0.9, 1]}
              fmtY={pct}
              xLabel="árvores na floresta"
              yLabel="acerto no teste"
              label={`Acerto no teste por número de árvores; com ${nTrees}, ${pct(acc)}; uma árvore sozinha, ${pct(model.singleAcc)}`}
            >
              <line className="ghost-line" x1={s.x(xd[0])} x2={s.x(xd[1])} y1={s.y(model.singleAcc)} y2={s.y(model.singleAcc)} />
              <text className="tick" x={s.x(xd[1]) - 4} y={s.y(model.singleAcc) + 12} textAnchor="end">
                uma árvore
              </text>
              <path className="curve" d={path} />
              <line className="probe" x1={s.x(nTrees)} x2={s.x(nTrees)} y1={s.y(yd[0])} y2={s.y(yd[1])} />
              <circle className={`pt hi tone-${beats ? 'healthy' : 'critical'}`} cx={s.x(nTrees)} cy={s.y(acc)} r={4.5} />
            </Plot>
            <div className="controls">
              <Slider label="árvores" value={nTrees} min={1} max={N_TREES} step={1} onChange={setNTrees} display={String(nTrees)} />
              <Slider
                label="cliente"
                value={client}
                min={0}
                max={GYM_TEST.length - 1}
                step={1}
                onChange={setClient}
                display={String(client + 1)}
              />
            </div>
            <div className="readouts">
              <Readout label="votos" value={`${yes} × ${nTrees - yes}`} hint="cancela × fica" />
              <Readout
                label="floresta diz"
                value={decision === 1 ? 'cancela' : 'fica'}
                tone={decision === real ? 'healthy' : 'critical'}
                hint={`na real: ${real === 1 ? 'cancelou' : 'ficou'}`}
              />
              <Readout label="acerto no teste" value={pct(acc)} tone={beats ? 'healthy' : 'pressured'} hint={`árvore única: ${pct(model.singleAcc)}`} />
            </div>
            {m ? (
              <p className="lab-note num">
                cliente {client + 1}: {GYM_FEATURES.map((f) => `${f.label} ${f.show(m[f.key])}`).join(' · ')}
              </p>
            ) : null}
          </div>
        }
      />
    );
  }

  const row = toRow(who);
  const votes = model.trees.reduce((a, t) => a + treeVote(t, row), 0);
  const chance = votes / N_TREES;
  const tone: Tone = chance > 0.5 ? 'critical' : chance > 0.3 ? 'pressured' : 'healthy';
  const order = model.importance.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
  const top = order[0]?.i ?? 0;
  const setField = (k: MemberFeature) => (v: number) => setWho({ ...who, [k]: v });
  return (
    <StepLayout
      text={
        <>
          <p>
            Mil árvores não cabem numa explicação como a da aula 07. O que a floresta dá em troca é a{' '}
            <strong>importância das features</strong>: quanto cada coluna, somando todas as perguntas
            de todas as árvores, reduziu o Gini. Aqui, {GYM_FEATURES[top]?.label} é de longe a que mais
            pesa.
          </p>
          <p>
            Cuidado ao ler: a idade não entra na regra que gerou estes dados e ainda assim ganha uma
            fatia. Colunas com muitos valores diferentes oferecem mais cortes e “parecem” importantes.
            Para conferir, embaralhe a coluna no teste e veja quanto o acerto cai (
            <code>permutation_importance</code>).
          </p>
          <Callout title="Quando usar">
            <p>
              Dados em tabela (clientes, pedidos, imóveis) e pouco tempo para ajustar: a floresta é um
              ótimo primeiro modelo. Não precisa padronizar (aula 05), pega relações tortas e quase não
              sofre overfitting. Perde quando você precisa explicar cada decisão, ou quando a resposta
              tem de sair em microssegundos.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label="Importância de cada feature na floresta"
          caption="Uma barra por feature; a altura é a importância (soma 100%). Acesa: a maior."
          rows={1}
          cols={N_FEATURES}
          maxH={30}
          scale={fitScale(1, N_FEATURES)}
          heights={model.importance.map((v) => Math.min(30, 2 + 60 * v))}
          hi={[top]}
          describe={(i) => `${GYM_FEATURES[i]?.label ?? ''} · ${pct(model.importance[i] ?? 0)}`}
        />
      }
      lab={
        <div className="lab">
          <div className="controls">
            {GYM_FEATURES.map((f) => (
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
          <div className="readouts">
            <Readout label="votos “cancela”" value={`${votes} de ${N_TREES}`} />
            <Readout label="chance de cancelar" value={pct(chance)} tone={tone} hint="fração das árvores" />
          </div>
          <p className={`lab-note tone-text-${tone}`}>
            {chance > 0.5
              ? 'Ligue hoje: ofereça uma aula em grupo ou um plano mais barato.'
              : chance > 0.3
                ? 'Fique de olho: um lembrete no app pode bastar.'
                : 'Cliente firme: nada a fazer por enquanto.'}
          </p>
          <ol className="sort-list">
            {order.map(({ v, i }) => (
              <li key={i}>
                <span>{GYM_FEATURES[i]?.label}</span>
                <span className="num">{pct(v)}</span>
              </li>
            ))}
          </ol>
        </div>
      }
    />
  );
}

export const lesson13: LessonDef = {
  id: 'random-forest',
  title: 'Random Forest',
  summary: 'Prever quem cancela a academia com muitas árvores: bootstrap, sorteio de features, votação e importância.',
  minutes: 12,
  steps: ['Uma árvore só tropeça', 'Sacola e sorteio', 'A votação', 'O que pesa e quando usar'],
  quiz: [
    {
      q: 'No bootstrap, cada árvore treina em quê?',
      options: [
        'Em todos os clientes, sempre na mesma ordem',
        'Num sorteio com reposição do mesmo tamanho do treino: uns repetidos, cerca de 1/3 de fora',
        'Só nos clientes que a árvore anterior errou',
        'Num pedaço do teste',
      ],
      answer: 1,
      why: 'Sortear com reposição faz cada árvore ver uma versão um pouco diferente dos dados. Treinar no que a anterior errou é a ideia do boosting (aula 14).',
    },
    {
      q: 'Por que a floresta sorteia só algumas features em cada pergunta?',
      options: [
        'Para treinar mais rápido, sem efeito no acerto',
        'Porque o scikit-learn não aguenta todas as colunas',
        'Para as árvores ficarem diferentes entre si; se todas começassem por “visitas”, errariam juntas',
        'Para tirar as features sensíveis do modelo',
      ],
      answer: 2,
      why: 'A votação só ajuda se os erros das árvores forem diferentes. Sem o sorteio, a coluna mais forte dominaria a raiz de todas.',
    },
    {
      q: 'A floresta passou de 100 para 1000 árvores. O que esperar no teste?',
      options: [
        'Overfitting forte, como uma árvore profunda',
        'Acerto parecido (a curva estabiliza) e um modelo mais lento',
        'Acerto de 100%',
        'O modelo vira uma regressão linear',
      ],
      answer: 1,
      why: 'Somar votos de mais árvores não decora o treino: a curva sobe e se estabiliza. O preço é tempo e memória.',
    },
  ],
  python: python13,
  challenge: challenge13,
  Body,
};
