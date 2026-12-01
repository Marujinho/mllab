import { useMemo, useState } from 'react';
import {
  BOOST_DEPTH,
  FLAT_FEATURES,
  FLAT_TRAIN,
  FLAT_TRAIN_SIZE,
  LEARNING_RATES,
  MAX_ROUNDS,
  XF_TEST,
  XF_TRAIN,
  YF_TEST,
  YF_TRAIN,
  bestRound,
  boost,
  boostPredict,
  brl,
  flatRow,
  flatRule,
  rmse,
  signedBrl,
  type Boosted,
  type Flat,
  type FlatFeature,
} from '../data/boosting';
import { predictTree, treeText, type TreeLeaf, type TreeNode } from '../data/forest';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge14, python14 } from './py/l14';
import type { LessonDef } from './types';

/** Escala da figura isométrica para a grade caber no quadro (cerca de 280 de largura). */
const fitScale = (rows: number, cols: number) => Math.min(3.2, 280 / ((cols * 16 + rows * 16 + 16) * Math.SQRT1_2));

const fmt2 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const thousand = (v: number) => `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;

/** Cada taxa de aprendizado treina uma vez (200 rodadas, cerca de 30 ms) e fica guardada. */
const runs = new Map<number, Boosted>();
function getRun(lr: number): Boosted {
  let r = runs.get(lr);
  if (!r) {
    r = boost(XF_TRAIN, YF_TRAIN, MAX_ROUNDS, lr, BOOST_DEPTH, XF_TEST, YF_TEST);
    runs.set(lr, r);
  }
  return r;
}

/** O modelo do último passo: taxa 0,1, parado na melhor rodada do teste (simplificação explicada no passo 3). */
const PRACTICE_LR = 0.1;

function leavesOf(t: TreeNode): TreeLeaf[] {
  return t.kind === 'leaf' ? [t] : [...leavesOf(t.left), ...leavesOf(t.right)];
}

const SHORT: Record<FlatFeature, string> = { area: 'área', rooms: 'quartos', metro: 'metrô', floor: 'andar' };

function Body({ step }: { step: number }) {
  const [feature, setFeature] = useState<FlatFeature>('area');
  const [eta1, setEta1] = useState(0.3);
  const [lr, setLr] = useState(0.1);
  const [rounds, setRounds] = useState(10);
  const [flat, setFlat] = useState<Omit<Flat, 'rent'>>({ area: 60, rooms: 2, metro: 400, floor: 8 });
  const run = useMemo(() => getRun(step === 3 ? PRACTICE_LR : lr), [lr, step]);
  const base = run.base;

  if (step === 0) {
    const info = FLAT_FEATURES.find((f) => f.key === feature) ?? FLAT_FEATURES[0];
    const values = FLAT_TRAIN.map((f) => f[feature]);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = (hi - lo) * 0.05 || 1;
    const xd: [number, number] = [lo - pad, hi + pad];
    const yd: [number, number] = [1000, 5500];
    const s = makeScale(xd, yd);
    const res = YF_TRAIN.map((y) => y - base);
    const worst = res.reduce((k, r, i) => (Math.abs(r) > Math.abs(res[k] ?? 0) ? i : k), 0);
    return (
      <StepLayout
        text={
          <>
            <p>
              Uma imobiliária online (dados simulados) quer sugerir o <strong>aluguel</strong> de cada
              apartamento novo. Temos {FLAT_TRAIN_SIZE} anúncios com área, quartos, distância do metrô,
              andar e o aluguel cobrado.
            </p>
            <p>
              O Gradient Boosting começa pelo palpite mais bobo possível: <strong>a média</strong>,{' '}
              {brl(base)} para todo mundo. O erro típico (RMSE, a raiz do erro quadrático médio da aula
              02) é {brl(run.train[0] ?? 0)}.
            </p>
            <Formula>resíduo = aluguel real − previsto</Formula>
            <p>
              O <strong>resíduo</strong> é o que falta (+) ou sobra (−) em cada apartamento. O resto da
              aula é isto: ir corrigindo os resíduos, um pouco por vez.
            </p>
            <p className="muted">Troque a coluna do eixo x: os resíduos acompanham a área, não o andar.</p>
          </>
        }
        figure={
          <Bars
            label="O resíduo de cada apartamento do treino quando o palpite é a média"
            caption="Altura = tamanho do resíduo. Acesos: mais caros que a média. Apagados: mais baratos."
            rows={10}
            cols={15}
            maxH={28}
            scale={fitScale(10, 15)}
            heights={res.map((r) => 2 + Math.min(26, Math.abs(r) / 80))}
            hi={res.flatMap((r, i) => (r > 0 ? [i] : []))}
            lo={res.flatMap((r, i) => (r <= 0 ? [i] : []))}
            describe={(i) => `apartamento ${i + 1} · ${brl(YF_TRAIN[i] ?? 0)} · resíduo ${signedBrl(res[i] ?? 0)}`}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={xd}
              yd={yd}
              xTicks={[lo, (lo + hi) / 2, hi].map((v) => Math.round(v))}
              yTicks={[1000, 2000, 3000, 4000, 5000]}
              fmtX={info?.show ?? String}
              fmtY={thousand}
              xLabel={info?.label ?? ''}
              yLabel="aluguel (R$)"
              label={`Aluguel por ${info?.label ?? ''}, com a média de ${brl(base)} e os resíduos`}
            >
              {FLAT_TRAIN.map((f, i) => (
                <line
                  key={`r${i}`}
                  className={`residual tone-${(res[i] ?? 0) > 0 ? 'healthy' : 'critical'}`}
                  x1={s.x(f[feature])}
                  x2={s.x(f[feature])}
                  y1={s.y(base)}
                  y2={s.y(f.rent)}
                />
              ))}
              <line className="fit-line" x1={s.x(xd[0])} x2={s.x(xd[1])} y1={s.y(base)} y2={s.y(base)} />
              {FLAT_TRAIN.map((f, i) => (
                <circle key={i} className="pt" cx={s.x(f[feature])} cy={s.y(f.rent)} r={2.4} />
              ))}
            </Plot>
            <div className="controls">
              <div className="segmented small" role="group" aria-label="Eixo x">
                {FLAT_FEATURES.map((f) => (
                  <button key={f.key} type="button" aria-pressed={feature === f.key} onClick={() => setFeature(f.key)}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="readouts">
              <Readout label="palpite (média)" value={brl(base)} />
              <Readout label="RMSE" value={brl(run.train[0] ?? 0)} tone="critical" hint="erro típico" />
              <Readout label="maior resíduo" value={signedBrl(res[worst] ?? 0)} hint={`apartamento ${worst + 1}`} />
            </div>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const tree = run.trees[0];
    if (!tree) return null;
    const leaves = leavesOf(tree);
    const before = YF_TRAIN.map(() => base);
    const after = XF_TRAIN.map((x) => base + eta1 * predictTree(tree, x));
    const xd: [number, number] = [1000, 5500];
    const s = makeScale(xd, xd);
    return (
      <StepLayout
        text={
          <>
            <p>
              Rodada 1: uma árvore <strong>rasa</strong> (profundidade {BOOST_DEPTH}, só {leaves.length}{' '}
              folhas) aprende os <strong>resíduos</strong>, não o aluguel. Ela descobre que apartamento
              pequeno de 1 quarto está {signedBrl(leaves[0]?.value ?? 0)} longe da média, e o grandão,{' '}
              {signedBrl(leaves[leaves.length - 1]?.value ?? 0)}.
            </p>
            <p>
              A previsão nova anda só um pedaço do que a árvore diz. Esse pedaço é a{' '}
              <strong>taxa de aprendizado</strong> η, a mesma ideia do passo do gradiente da aula 03.
            </p>
            <Formula>
              F₁(x) = F₀ + η · h₁(x)
              <br />
              F₀ = média · h₁ = árvore nos resíduos
            </Formula>
            <p className="muted">
              Mova η. No gráfico, a previsão de cada apartamento contra o real: quanto mais perto da
              diagonal, melhor.
            </p>
          </>
        }
        figure={
          <Bars
            label="As folhas da árvore da rodada 1: a correção que cada uma soma"
            caption="Altura = tamanho da correção. Acesas: somam (mais caro que a média). Apagadas: tiram."
            rows={1}
            cols={leaves.length}
            maxH={30}
            scale={fitScale(1, leaves.length)}
            heights={leaves.map((l) => 3 + Math.min(27, Math.abs(l.value) / 55))}
            hi={leaves.flatMap((l, i) => (l.value > 0 ? [i] : []))}
            lo={leaves.flatMap((l, i) => (l.value <= 0 ? [i] : []))}
            describe={(i) => `folha ${i + 1} · ${leaves[i]?.n ?? 0} apartamentos · ${signedBrl(leaves[i]?.value ?? 0)}`}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={xd}
              yd={xd}
              xTicks={[1000, 2000, 3000, 4000, 5000]}
              yTicks={[1000, 2000, 3000, 4000, 5000]}
              fmtX={thousand}
              fmtY={thousand}
              xLabel="aluguel real"
              yLabel="previsto"
              label={`Previsto contra real depois de 1 rodada com η ${fmt2(eta1)}; RMSE ${brl(rmse(YF_TRAIN, after))}`}
            >
              <line className="ghost-line" x1={s.x(xd[0])} y1={s.y(xd[0])} x2={s.x(xd[1])} y2={s.y(xd[1])} />
              {YF_TRAIN.map((y, i) => (
                <circle key={i} className="pt" cx={s.x(y)} cy={s.y(after[i] ?? base)} r={2.4} />
              ))}
            </Plot>
            <div className="controls">
              <Slider label="η" value={eta1} min={0} max={1} step={0.05} onChange={setEta1} display={fmt2(eta1)} />
            </div>
            <div className="readouts">
              <Readout label="RMSE antes" value={brl(rmse(YF_TRAIN, before))} hint="só a média" />
              <Readout
                label="RMSE depois"
                value={brl(rmse(YF_TRAIN, after))}
                tone={eta1 === 0 ? 'critical' : 'healthy'}
                hint={eta1 === 0 ? 'η = 0 não muda nada' : '1 rodada'}
              />
            </div>
            <pre className="code-out">
              {treeText(tree, flatRule, (l) => `${signedBrl(l.value)} (${l.n} apartamentos)`).join('\n')}
            </pre>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const best = bestRound(run.test);
    const tr = run.train[rounds] ?? 0;
    const te = run.test[rounds] ?? 0;
    const xd: [number, number] = [0, MAX_ROUNDS];
    const yd: [number, number] = [0, 1100];
    const s = makeScale(xd, yd);
    const line = (v: number[]) => 'M' + v.map((e, i) => `${s.x(i).toFixed(1)} ${s.y(e).toFixed(1)}`).join('L');
    const COLS = 20;
    const sampled = Array.from({ length: COLS }, (_, i) => i * (MAX_ROUNDS / COLS));
    const col = Math.min(COLS - 1, Math.round(rounds / (MAX_ROUNDS / COLS)));
    const bestCol = Math.min(COLS - 1, Math.round(best / (MAX_ROUNDS / COLS)));
    const late = rounds > best + 20 && te > (run.test[best] ?? 0) + 10;
    return (
      <StepLayout
        text={
          <>
            <p>
              E repete: com a previsão nova, calcula os resíduos de novo, treina outra árvore rasa neles,
              anda mais um pedaço. Cada árvore corrige o que as anteriores ainda erram. Depois de R
              rodadas:
            </p>
            <Formula>F(x) = média + η·h₁(x) + η·h₂(x) + … + η·h_R(x)</Formula>
            <p>
              O erro de <strong>treino</strong> cai a cada rodada, sempre. O de <strong>teste</strong>{' '}
              cai, chega num mínimo e volta a subir: as últimas árvores já estão aprendendo o ruído dos{' '}
              {FLAT_TRAIN_SIZE} anúncios. É overfitting de novo, e a saída é a mesma da aula 12: parar na
              melhor rodada. Aqui, para enxergar, olhamos o teste; num projeto de verdade a rodada se
              escolhe numa <strong>validação</strong> separada e o teste fica guardado para o fim.
            </p>
            <p className="muted">
              Compare as taxas: com η = 1 o mínimo chega cedo e o teste estraga rápido; com η pequeno
              leva mais rodadas, mas costuma ir mais fundo.
            </p>
          </>
        }
        figure={
          <Bars
            label="RMSE a cada 10 rodadas: fileira de trás, treino; da frente, teste"
            caption={`η ${fmt2(lr)}. Aceso: a rodada escolhida. O ponto marca a melhor rodada no teste.`}
            rows={2}
            cols={COLS}
            maxH={28}
            scale={fitScale(2, COLS)}
            heights={[...sampled.map((r) => 2 + (26 * (run.train[r] ?? 0)) / 1100), ...sampled.map((r) => 2 + (26 * (run.test[r] ?? 0)) / 1100)]}
            hi={[col, COLS + col]}
            mark={COLS + bestCol}
            describe={(i) => {
              const r = sampled[i % COLS] ?? 0;
              const v = i < COLS ? run.train[r] : run.test[r];
              return `rodada ${r} · ${i < COLS ? 'treino' : 'teste'} ${brl(v ?? 0)}`;
            }}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={xd}
              yd={yd}
              xTicks={[0, 50, 100, 150, 200]}
              yTicks={[0, 250, 500, 750, 1000]}
              fmtY={(v) => `R$ ${v}`}
              xLabel="rodada"
              yLabel="RMSE"
              label={`RMSE de treino e teste por rodada com η ${fmt2(lr)}; na rodada ${rounds}, treino ${brl(tr)} e teste ${brl(te)}`}
            >
              <path className="curve" d={line(run.train)} />
              <path className="ghost-line" d={line(run.test)} fill="none" />
              <line className="probe" x1={s.x(rounds)} x2={s.x(rounds)} y1={s.y(yd[0])} y2={s.y(yd[1])} />
              <circle className="pt dim" cx={s.x(best)} cy={s.y(run.test[best] ?? 0)} r={3} />
              <circle className="pt hi" cx={s.x(rounds)} cy={s.y(tr)} r={4.5} />
              <circle className={`pt hi tone-${late ? 'critical' : 'healthy'}`} cx={s.x(rounds)} cy={s.y(te)} r={4.5} />
            </Plot>
            <div className="controls">
              <div className="segmented small" role="group" aria-label="Taxa de aprendizado">
                {LEARNING_RATES.map((v) => (
                  <button key={v} type="button" aria-pressed={lr === v} onClick={() => setLr(v)}>
                    η {fmt2(v)}
                  </button>
                ))}
              </div>
              <Slider label="rodadas" value={rounds} min={0} max={MAX_ROUNDS} step={1} onChange={setRounds} display={String(rounds)} />
            </div>
            <div className="readouts">
              <Readout label="treino" value={brl(tr)} />
              <Readout label="teste" value={brl(te)} tone={late ? 'critical' : rounds === best ? 'healthy' : 'pressured'} />
              <Readout label="melhor rodada" value={String(best)} hint={`teste ${brl(run.test[best] ?? 0)}`} />
            </div>
            <div className="row">
              <button type="button" className="button primary" onClick={() => setRounds(best)}>
                Parar na melhor rodada
              </button>
            </div>
          </div>
        }
      />
    );
  }

  const best = bestRound(run.test);
  const x = flatRow(flat);
  const pieces = run.trees.slice(0, best).map((t) => run.lr * predictTree(t, x));
  const price = boostPredict(run, x, best);
  const shown = pieces.slice(0, 20);
  const setField = (k: FlatFeature) => (v: number) => setFlat({ ...flat, [k]: v });
  return (
    <StepLayout
      text={
        <>
          <p>
            No dia a dia ninguém escreve esse laço. O scikit-learn tem o{' '}
            <code>HistGradientBoostingRegressor</code>: a mesma ideia, mas ele agrupa cada coluna em
            até 255 faixas antes de procurar os cortes (muito mais rápido), aceita valores faltantes e
            para sozinho quando o erro de validação passa algumas rodadas sem melhorar
            (<code>early_stopping</code>).
          </p>
          <p>
            <strong>XGBoost</strong>, <strong>LightGBM</strong> e <strong>CatBoost</strong> são a mesma
            ideia otimizada: regularização, cálculo em paralelo, categorias tratadas direto. Dominam as
            competições com dados em tabela. São pacotes à parte; aqui ficamos no do scikit-learn, e
            trocar um pelo outro depois é questão de poucas linhas.
          </p>
          <Callout title="Floresta × boosting">
            <p>
              A floresta (aula 13) treina árvores fundas <em>independentes</em> e tira a média: corta a
              instabilidade e quase não exige ajuste. O boosting treina árvores rasas <em>em fila</em>,
              cada uma corrigindo a anterior: costuma errar menos, mas pede ajuste de η e de rodadas, e
              passa do ponto se você deixar.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label="As correções das primeiras 20 rodadas para o apartamento escolhido"
          caption="Uma barra por rodada; altura = tamanho da correção. Acesas: somam. Apagadas: tiram."
          rows={2}
          cols={10}
          maxH={28}
          scale={fitScale(2, 10)}
          heights={Array.from({ length: 20 }, (_, i) => 2 + Math.min(26, Math.abs(shown[i] ?? 0) / 6))}
          hi={shown.flatMap((p, i) => (p > 0 ? [i] : []))}
          lo={shown.flatMap((p, i) => (p <= 0 ? [i] : []))}
          describe={(i) => `rodada ${i + 1} · ${signedBrl(shown[i] ?? 0)}`}
        />
      }
      lab={
        <div className="lab">
          <div className="controls">
            {FLAT_FEATURES.map((f) => (
              <Slider
                key={f.key}
                label={SHORT[f.key]}
                value={flat[f.key]}
                min={f.min}
                max={f.max}
                step={f.step}
                onChange={setField(f.key)}
                display={f.show(flat[f.key])}
              />
            ))}
          </div>
          <div className="readouts">
            <Readout label="aluguel sugerido" value={brl(price)} tone="healthy" hint={`η ${fmt2(PRACTICE_LR)} · ${best} rodadas`} />
            <Readout label="começou em" value={brl(base)} hint="a média" />
            <Readout label="correções" value={signedBrl(price - base)} hint={`soma de ${best} árvores`} />
          </div>
          <p className="lab-note num">
            {brl(base)} {shown.slice(0, 5).map((p) => signedBrl(p)).join(' ')} … = {brl(price)}
          </p>
        </div>
      }
    />
  );
}

export const lesson14: LessonDef = {
  id: 'gradient-boosting',
  title: 'Gradient Boosting',
  summary: 'Prever o aluguel começando pela média e somando árvores rasas que corrigem os resíduos, rodada a rodada.',
  minutes: 12,
  steps: ['Comece pela média', 'Uma árvore nos resíduos', 'Muitas rodadas', 'Na prática'],
  quiz: [
    {
      q: 'No Gradient Boosting, cada árvore nova aprende o quê?',
      options: [
        'O aluguel, do zero, numa amostra sorteada',
        'Os resíduos: o que a soma das árvores anteriores ainda erra',
        'Só os apartamentos do teste',
        'A média do aluguel',
      ],
      answer: 1,
      why: 'Uma árvore por vez corrige o que falta. Treinar do zero em amostras sorteadas e votar é a Random Forest da aula 13.',
    },
    {
      q: 'Com η = 1 e 200 rodadas, o RMSE de treino é baixíssimo e o de teste subiu. O que fazer?',
      options: [
        'Mais rodadas, para o teste voltar a cair',
        'Nada: o erro de treino é o que importa',
        'Diminuir η e parar na rodada de menor erro de validação',
        'Trocar o RMSE pelo MAE',
      ],
      answer: 2,
      why: 'As últimas rodadas aprendem ruído. Passo menor e parada antecipada (early stopping) seguram o overfitting.',
    },
    {
      q: 'Qual a relação entre o HistGradientBoostingRegressor e o XGBoost?',
      options: [
        'Nenhuma: um é floresta, o outro é rede neural',
        'O XGBoost é o nome em inglês do mesmo código do scikit-learn',
        'São implementações diferentes da mesma ideia: árvores em sequência nos resíduos',
        'O XGBoost só serve para classificação',
      ],
      answer: 2,
      why: 'XGBoost, LightGBM, CatBoost e o HistGradientBoosting do scikit-learn são boosting de árvores, com otimizações diferentes. Não são o mesmo programa.',
    },
  ],
  python: python14,
  challenge: challenge14,
  Body,
};
