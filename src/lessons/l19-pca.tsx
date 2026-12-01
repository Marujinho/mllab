import { useState } from 'react';
import { bestOf, fitScaler, transform } from '../data/clusters';
import {
  PER_STYLE,
  SONGS,
  SONG_COLS,
  SONG_X,
  STYLES,
  angleOf,
  componentsFor,
  covariance,
  cumulative,
  fitPca,
  project,
  purity,
  topLoadings,
  varianceAlong,
} from '../data/pca';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider } from '../labs/Plot';
import { GroupMark, GroupSym } from '../labs/Groups';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge19, python19 } from './py/l19';
import type { LessonDef } from './types';

const N = SONGS.length;
const D = SONG_COLS.length;
const TRUTH = SONGS.map((s) => s.style);

/** Os 28 pares de colunas possíveis para um gráfico de dois eixos. */
const PAIRS: [number, number][] = [];
for (let a = 0; a < D; a++) for (let b = a + 1; b < D; b++) PAIRS.push([a, b]);
const START_PAIR = PAIRS.findIndex(([a, b]) => a === 0 && b === 7);

/** Média padronizada de cada estilo em cada coluna (a figura do passo 1). */
const SCALER = fitScaler(SONG_X);
const ZALL = transform(SCALER, SONG_X);
const STYLE_Z = STYLES.flatMap((_, s) =>
  SONG_COLS.map((_, j) => {
    const mine = ZALL.filter((_, i) => TRUTH[i] === s);
    return mine.reduce((acc, r) => acc + (r[j] ?? 0), 0) / (mine.length || 1);
  }),
);

/* Passo 2: energia × acústica, padronizadas. */
const E = 1;
const A = 2;
const Z2 = ZALL.map((r) => [r[E] ?? 0, r[A] ?? 0]);
const S2 = covariance(Z2);
const TOTAL2 = (S2[0]?.[0] ?? 0) + (S2[1]?.[1] ?? 0);
const PCA2 = fitPca(Z2, false);
const BEST_ANGLE = Math.round(angleOf(PCA2.components[0] ?? [1, 0]));
const ANGLES = Array.from({ length: 12 }, (_, i) => i * 15);
const ANGLE_VAR = ANGLES.map((a) => varianceAlong(S2, a));

/* Passos 3 e 4: as 8 colunas. */
const FIT = fitPca(SONG_X, true);
const RAW = fitPca(SONG_X, false);
const Y = project(FIT, SONG_X, 2);
const KM = bestOf(Y, 4);
const PURITY = purity(KM.labels, TRUTH, 4);
const KEEP2 = cumulative(FIT.ratio)[1] ?? 0;
const PC1_MIN = Math.min(...Y.map((y) => y[0] ?? 0));
const PC1_MAX = Math.max(...Y.map((y) => y[0] ?? 0));

const num = (v: number, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v: number, d = 0) => `${num(v * 100, d)}%`;
const signed = (w: number) => `${w < 0 ? '−' : '+'} ${num(Math.abs(w), 2)}`;

function Legend() {
  return (
    <p className="lab-note">
      {STYLES.map((s, i) => (
        <span key={s.name}>
          {i > 0 ? ' · ' : ''}
          <GroupSym g={i} /> {s.name}
        </span>
      ))}
    </p>
  );
}

/** A fórmula de uma componente com as 3 colunas que mais pesam. */
const recipe = (comp: number[]) =>
  topLoadings(comp, 3)
    .map((l, i) => `${i === 0 ? (l.weight < 0 ? '−' : '') + num(Math.abs(l.weight), 2) : signed(l.weight)}·${SONG_COLS[l.col]?.label ?? ''}`)
    .join(' ');

function Body({ step }: { step: number }) {
  const [pair, setPair] = useState(START_PAIR);
  const [angle, setAngle] = useState(30);
  const [keep, setKeep] = useState(2);
  const [scaled, setScaled] = useState(true);
  const [paint, setPaint] = useState<'style' | 'kmeans'>('style');

  if (step === 0) {
    const [a, b] = PAIRS[pair] ?? [0, 1];
    const ca = SONG_COLS[a];
    const cb = SONG_COLS[b];
    const range = (j: number): [number, number] => {
      const vs = SONG_X.map((r) => r[j] ?? 0);
      const lo = Math.min(...vs);
      const hi = Math.max(...vs);
      const p = (hi - lo) * 0.08 || 1;
      return [lo - p, hi + p];
    };
    const xd = range(a);
    const yd = range(b);
    const s = makeScale(xd, yd);
    const ticks = (d: [number, number]) => [d[0] + (d[1] - d[0]) * 0.1, (d[0] + d[1]) / 2, d[1] - (d[1] - d[0]) * 0.1];
    return (
      <StepLayout
        text={
          <>
            <p>
              Um app de streaming descreve cada música com <strong>{D} números</strong>: dançante, energia,
              acústica, fala, duração, BPM, volume e popularidade. Temos {N} músicas de {STYLES.length} estilos.
            </p>
            <p>
              Para enxergar uma base, desenhamos dois eixos. Mas com {D} colunas são{' '}
              <strong>{PAIRS.length} gráficos possíveis</strong>, e cada um mostra só duas colunas por vez.
              Uns separam os estilos, outros misturam tudo, e nenhum mostra o todo.
            </p>
            <p>
              O <strong>PCA</strong> (análise de componentes principais) resume as {D} colunas em poucas
              colunas novas, guardando o máximo da informação. Com 2, cabe num gráfico só.
            </p>
            <p className="muted">Troque o par de colunas. Algum separa os 4 estilos de uma vez?</p>
          </>
        }
        figure={
          <Bars
            label="Média de cada estilo em cada coluna, padronizada"
            caption="Fileiras: estilos. Colunas: as 8 características. Acesas: as duas do gráfico."
            rows={STYLES.length}
            cols={D}
            maxH={30}
            scale={2.3}
            heights={STYLE_Z.map((z) => 2 + Math.max(0, Math.min(28, 14 + 9 * z)))}
            hi={STYLES.flatMap((_, s) => [s * D + a, s * D + b])}
            describe={(i) => {
              const st = STYLES[Math.floor(i / D)];
              const c = SONG_COLS[i % D];
              return st && c ? `${st.name} · ${c.label} ${num(STYLE_Z[i] ?? 0, 2)} desvios da média` : '';
            }}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={xd}
              yd={yd}
              xTicks={ticks(xd)}
              yTicks={ticks(yd)}
              fmtX={(v) => ca?.show(v) ?? String(v)}
              fmtY={(v) => cb?.show(v) ?? String(v)}
              xLabel={ca?.label ?? ''}
              yLabel={cb?.label ?? ''}
              label={`As ${N} músicas por ${ca?.label} e ${cb?.label}, com a forma do estilo`}
            >
              {SONG_X.map((r, i) => (
                <GroupMark key={i} g={TRUTH[i] ?? 0} x={s.x(r[a] ?? 0)} y={s.y(r[b] ?? 0)} />
              ))}
            </Plot>
            <Legend />
            <div className="controls">
              <Slider
                label="par"
                value={pair}
                min={0}
                max={PAIRS.length - 1}
                step={1}
                onChange={setPair}
                display={`${pair + 1} de ${PAIRS.length}`}
              />
            </div>
            <div className="readouts">
              <Readout label="músicas" value={String(N)} hint={`${PER_STYLE} por estilo`} />
              <Readout label="colunas" value={String(D)} />
              <Readout label="gráficos" value={String(PAIRS.length)} tone="pressured" hint="pares de 2 eixos" />
            </div>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const dom: [number, number] = [-2.6, 2.6];
    const s = makeScale(dom, dom);
    const rad = (angle * Math.PI) / 180;
    const u = [Math.cos(rad), Math.sin(rad)];
    const v = varianceAlong(S2, angle);
    const share = TOTAL2 > 0 ? v / TOTAL2 : 0;
    const at = ANGLES.reduce((k, a, i) => (Math.abs(a - angle) < Math.abs((ANGLES[k] ?? 0) - angle) ? i : k), 0);
    const best = angle === BEST_ANGLE;
    return (
      <StepLayout
        text={
          <>
            <p>
              Comece com duas colunas: energia e acústica, padronizadas (média 0, desvio 1, como na aula 05).
              Elas andam em sentidos opostos: música acústica tem pouca energia.
            </p>
            <p>
              Passe uma reta pela origem e <strong>projete</strong> cada música nela (as tracejadas). A{' '}
              <strong>variância</strong> dos pontos projetados diz quanto do espalhamento a reta guardou.
            </p>
            <Formula>variância na reta = soma das projeções² / (n − 1)</Formula>
            <p>
              A direção que guarda mais é a <strong>primeira componente principal</strong> (PC1). A PC2 é a
              perpendicular, com o que sobrou. Aqui a PC1 vira um eixo só, “energética ↔ acústica”, com{' '}
              {pct(varianceAlong(S2, BEST_ANGLE) / TOTAL2)} do espalhamento das duas colunas.
            </p>
          </>
        }
        figure={
          <Bars
            label="Variância guardada para cada ângulo da reta"
            caption={`Altura: variância na reta, de 0° a 165°. Aceso: a PC1 (${BEST_ANGLE}°). O ponto é o seu ângulo.`}
            rows={1}
            cols={ANGLES.length}
            maxH={30}
            scale={2}
            heights={ANGLE_VAR.map((x) => 2 + (28 * x) / (Math.max(...ANGLE_VAR) || 1))}
            hi={[ANGLES.indexOf(BEST_ANGLE)]}
            mark={at}
            describe={(i) => `${ANGLES[i] ?? 0}° · variância ${num(ANGLE_VAR[i] ?? 0, 3)}`}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={dom}
              yd={dom}
              xTicks={[-2, 0, 2]}
              yTicks={[-2, 0, 2]}
              xLabel="energia (padronizada)"
              yLabel="acústica (padronizada)"
              label={`Energia por acústica; reta a ${angle} graus guarda variância ${num(v, 3)}`}
            >
              {Z2.map((z, i) => {
                const t = (z[0] ?? 0) * (u[0] ?? 0) + (z[1] ?? 0) * (u[1] ?? 0);
                return <line key={`r${i}`} className="residual" x1={s.x(z[0] ?? 0)} y1={s.y(z[1] ?? 0)} x2={s.x(t * (u[0] ?? 0))} y2={s.y(t * (u[1] ?? 0))} />;
              })}
              <line className="fit-line" x1={s.x(-3 * (u[0] ?? 0))} y1={s.y(-3 * (u[1] ?? 0))} x2={s.x(3 * (u[0] ?? 0))} y2={s.y(3 * (u[1] ?? 0))} />
              {Z2.map((z, i) => (
                <GroupMark key={i} g={TRUTH[i] ?? 0} x={s.x(z[0] ?? 0)} y={s.y(z[1] ?? 0)} r={3.2} />
              ))}
            </Plot>
            <Legend />
            <div className="controls">
              <Slider label="ângulo" value={angle} min={0} max={175} step={5} onChange={setAngle} display={`${angle}°`} />
            </div>
            <div className="row">
              <button type="button" className="button primary" onClick={() => setAngle(BEST_ANGLE)}>
                Achar a direção de maior espalhamento
              </button>
            </div>
            <div className="readouts">
              <Readout label="variância" value={num(v, 3)} tone={best ? 'healthy' : 'ok'} hint="na reta" />
              <Readout label="guardou" value={pct(share)} tone={best ? 'healthy' : share < 0.5 ? 'critical' : 'pressured'} hint="das duas colunas" />
            </div>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const fit = scaled ? FIT : RAW;
    const cum = cumulative(fit.ratio);
    const m = Math.min(keep, D);
    const xd: [number, number] = [0.4, D + 0.6];
    const yd: [number, number] = [0, 1];
    const s = makeScale(xd, yd);
    const path = 'M' + cum.map((c, i) => `${s.x(i + 1).toFixed(1)} ${s.y(c).toFixed(1)}`).join('L');
    const need90 = componentsFor(fit.ratio, 0.9);
    return (
      <StepLayout
        text={
          <>
            <p>
              Com as {D} colunas o PCA acha {D} componentes, uma perpendicular à outra, da que mais guarda
              para a que menos. A fração de cada uma é a <strong>variância explicada</strong>; somadas dão
              100%.
            </p>
            <Formula>variância explicada da PCk = variância na PCk / variância total</Formula>
            <p>
              Quantas guardar? Some até chegar perto de 90%, ou pare onde a próxima quase não acrescenta (o
              mesmo cotovelo da aula 18). Aqui {componentsFor(FIT.ratio, 0.9)} componentes guardam 90%; as{' '}
              {D - componentsFor(FIT.ratio, 0.9)} últimas são quase ruído.
            </p>
            <Callout title="Escala antes">
              <p>
                O PCA procura variância, e variância depende da unidade. Sem padronizar, BPM (dezenas) e
                popularidade (0 a 100) espalham muito mais que acústica (0 a 1) e levam quase tudo para a PC1.
                Use StandardScaler antes.
              </p>
            </Callout>
          </>
        }
        figure={
          <Bars
            label="Variância explicada de cada componente"
            caption={`Altura: variância explicada. Acesas: as ${m} que você guarda (${pct(cum[m - 1] ?? 0)}).`}
            rows={1}
            cols={D}
            maxH={30}
            scale={2.4}
            heights={fit.ratio.map((r) => 1 + 29 * r)}
            hi={Array.from({ length: m }, (_, i) => i)}
            describe={(i) => `PC${i + 1} · ${pct(fit.ratio[i] ?? 0, 1)} · acumulado ${pct(cum[i] ?? 0, 1)}`}
          />
        }
        lab={
          <div className="lab">
            <Plot
              s={s}
              xd={xd}
              yd={yd}
              xTicks={Array.from({ length: D }, (_, i) => i + 1)}
              yTicks={[0, 0.25, 0.5, 0.75, 1]}
              fmtX={(v) => `PC${v}`}
              fmtY={(v) => pct(v)}
              xLabel="componente"
              yLabel="variância explicada"
              label={`Variância explicada por componente; as ${m} primeiras guardam ${pct(cum[m - 1] ?? 0)}`}
            >
              {fit.ratio.map((r, i) => (
                <rect
                  key={i}
                  className={i < m ? 'pt hi' : 'pt dim'}
                  x={s.x(i + 1) - 10}
                  y={s.y(r)}
                  width={20}
                  height={Math.max(0.5, s.y(0) - s.y(r))}
                />
              ))}
              <path className="curve" d={path} />
              <line className="ghost-line" x1={s.x(xd[0])} x2={s.x(xd[1])} y1={s.y(0.9)} y2={s.y(0.9)} />
              <line className="probe" x1={s.x(m + 0.5)} x2={s.x(m + 0.5)} y1={s.y(0)} y2={s.y(1)} />
            </Plot>
            <div className="controls">
              <Slider label="guardar" value={keep} min={1} max={D} step={1} onChange={setKeep} display={`${keep} de ${D}`} />
              <div className="segmented small" role="group" aria-label="Padronizar antes">
                <button type="button" aria-pressed={scaled} onClick={() => setScaled(true)}>
                  com escala
                </button>
                <button type="button" aria-pressed={!scaled} onClick={() => setScaled(false)}>
                  sem escala
                </button>
              </div>
            </div>
            <div className="readouts">
              <Readout label="guardado" value={pct(cum[m - 1] ?? 0)} tone={(cum[m - 1] ?? 0) >= 0.9 ? 'healthy' : 'ok'} hint={`com ${m} colunas novas`} />
              <Readout label="para 90%" value={String(need90)} hint="componentes" />
              <Readout label="PC1" value={pct(fit.ratio[0] ?? 0)} tone={scaled ? 'ok' : 'critical'} />
            </div>
            <p className="lab-note num">PC1 ≈ {recipe(fit.components[0] ?? [])} …</p>
          </div>
        }
      />
    );
  }

  const xd: [number, number] = [-3, 4.6];
  const yd: [number, number] = [-3, 3];
  const s = makeScale(xd, yd);
  const groupOf = (i: number) => (paint === 'style' ? (TRUTH[i] ?? 0) : (KM.labels[i] ?? 0));
  const pc1 = FIT.components[0] ?? [];
  const pc2 = FIT.components[1] ?? [];
  return (
    <StepLayout
      text={
        <>
          <p>
            Agora cada música vira <strong>dois números</strong>: a posição na PC1 e na PC2. As {D} colunas
            cabem num gráfico só, com {pct(KEEP2)} da variância. E os 4 estilos aparecem separados, embora o
            PCA nunca tenha visto a coluna “estilo”.
          </p>
          <p>
            Dá para combinar com a aula 18: rode o <strong>K-means</strong> nessas 2 colunas e ele acha os
            grupos, também sem rótulo. Pinte pelos grupos e compare com os estilos.
          </p>
          <ul>
            <li>
              <strong>Use</strong> para enxergar bases com muitas colunas, comprimir antes de outro modelo e
              tirar colunas que só repetem informação.
            </li>
            <li>
              <strong>Cuidado</strong>: cada componente é uma mistura de colunas, mais difícil de explicar que
              “energia” (lembra a aula 07?). E o PCA só acha direções retas.
            </li>
          </ul>
        </>
      }
      figure={
        <Bars
          label="As músicas por estilo; a altura é a posição na PC1"
          caption="Fileiras: estilos. Altura: PC1 (acústica é alta). Acesas: PC2 positiva."
          rows={STYLES.length}
          cols={PER_STYLE}
          maxH={30}
          scale={1.9}
          heights={Y.map((y) => 2 + (28 * ((y[0] ?? 0) - PC1_MIN)) / (PC1_MAX - PC1_MIN || 1))}
          hi={Y.flatMap((y, i) => ((y[1] ?? 0) > 0 ? [i] : []))}
          describe={(i) => {
            const st = STYLES[TRUTH[i] ?? 0];
            const y = Y[i] ?? [];
            return `música ${i + 1} · ${st?.name ?? ''} · PC1 ${num(y[0] ?? 0, 2)} · PC2 ${num(y[1] ?? 0, 2)}`;
          }}
        />
      }
      lab={
        <div className="lab">
          <Plot
            s={s}
            xd={xd}
            yd={yd}
            xTicks={[-2, 0, 2, 4]}
            yTicks={[-2, 0, 2]}
            xLabel="PC1"
            yLabel="PC2"
            label={`As ${N} músicas em 2 componentes, pintadas por ${paint === 'style' ? 'estilo' : 'grupo do K-means'}`}
          >
            {Y.map((y, i) => (
              <GroupMark key={i} g={groupOf(i)} x={s.x(y[0] ?? 0)} y={s.y(y[1] ?? 0)} />
            ))}
          </Plot>
          {paint === 'style' ? (
            <Legend />
          ) : (
            <p className="lab-note">
              {[0, 1, 2, 3].map((g) => (
                <span key={g}>
                  {g > 0 ? ' · ' : ''}
                  <GroupSym g={g} /> grupo {g}
                </span>
              ))}
            </p>
          )}
          <div className="controls">
            <div className="segmented small" role="group" aria-label="Pintar por">
              <button type="button" aria-pressed={paint === 'style'} onClick={() => setPaint('style')}>
                estilo (o PCA não viu)
              </button>
              <button type="button" aria-pressed={paint === 'kmeans'} onClick={() => setPaint('kmeans')}>
                K-means, k = 4
              </button>
            </div>
          </div>
          <div className="readouts">
            <Readout label="guardado" value={pct(KEEP2)} hint="em 2 colunas" />
            <Readout label="pureza" value={pct(PURITY)} tone={PURITY === 1 ? 'healthy' : 'pressured'} hint="grupos de um estilo só" />
          </div>
          <p className="lab-note num">
            PC1 ≈ {recipe(pc1)} · PC2 ≈ {recipe(pc2)}
          </p>
        </div>
      }
    />
  );
}

export const lesson19: LessonDef = {
  id: 'pca',
  title: 'PCA',
  summary: 'Resumir 8 características de músicas em 2 colunas: variância, componentes principais, variância explicada e projeção.',
  minutes: 12,
  steps: ['Muitas colunas', 'A direção que mais espalha', 'Quanto guardar', 'Duas colunas no lugar de oito'],
  quiz: [
    {
      q: 'O que é a primeira componente principal (PC1)?',
      options: [
        'A coluna original com o maior valor médio',
        'A direção em que os dados mais se espalham (maior variância)',
        'O estilo de música mais comum',
        'A média de todas as colunas',
      ],
      answer: 1,
      why: 'O PCA procura a direção que guarda mais variância ao projetar os pontos. A PC2 é perpendicular a ela e guarda o máximo do que sobrou.',
    },
    {
      q: 'As 2 primeiras componentes têm variância explicada de 49% e 24%. O que isso quer dizer?',
      options: [
        'Que 73% das músicas foram classificadas certo',
        'Que o modelo tem 73% de acurácia',
        'Que as 2 colunas novas guardam 73% do espalhamento das 8 originais',
        'Que 27% das colunas eram constantes',
      ],
      answer: 2,
      why: 'Variância explicada não é acerto: é quanto da variação total cada componente carrega. Somadas, todas as componentes dão 100%.',
    },
    {
      q: 'Por que padronizar as colunas antes do PCA?',
      options: [
        'Porque sem escala colunas de números grandes, como BPM, dominam a variância e a PC1',
        'Porque o PCA só aceita números entre 0 e 1',
        'Porque padronizar aumenta o número de componentes',
        'Não precisa: o PCA ignora as unidades',
      ],
      answer: 0,
      why: 'Variância depende da unidade. BPM varia em dezenas e acústica em décimos; sem StandardScaler, a PC1 vira praticamente “BPM”.',
    },
  ],
  python: python19,
  challenge: challenge19,
  Body,
};
