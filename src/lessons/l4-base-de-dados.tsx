import { useState } from 'react';
import { fmt } from '../data/apartments';
import {
  binRates,
  FEATURES,
  honestRule,
  leakyRule,
  matchRate,
  PAIRS,
  PROFILES,
  ruleAccuracy,
  SWIPES,
  withinKm,
  type FeatureKey,
  type Pair,
} from '../data/dating';
import { Bars } from '../figures/Bars';
import { makeScale, Plot, Readout, Slider } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge4, python4 } from './py/l4';
import type { LessonDef } from './types';

const N = PAIRS.length;
const ROWS = 4;
const COLS = N / ROWS;
const LIKES = SWIPES.filter((s) => s.like).length;
const MATCHES = PAIRS.filter((p) => p.match).length;
const RATE = matchRate(PAIRS);
const NAME = new Map(PROFILES.map((p) => [p.id, p.name]));
const pct = (r: number, d = 0) => `${fmt(r * 100, d)}%`;
const yesNo = (v: boolean | null) => (v === null ? '—' : v ? 'sim' : 'não');

/** Cada bloco é um swipe (e, depois, um par): alto se teve like. */
const LIKE_HEIGHTS = PAIRS.map((p) => (p.like ? 16 : 5));
const indexesWhere = (f: (p: Pair, i: number) => boolean) =>
  PAIRS.flatMap((p, i) => (f(p, i) ? [i] : []));
const MATCH_CELLS = indexesWhere((p) => p.match);
const describePair = (i: number) => {
  const p = PAIRS[i];
  return p ? `${p.fromName} viu ${p.toName} · ${p.km} km · ${p.match ? 'match' : 'sem match'}` : '';
};

const PREVIEW = 12;
const YD: [number, number] = [-0.6, 1.6];

type Filter = 'all' | 'likes' | 'matches';
type Trap = 'leak' | 'imbalance' | 'sample';

function Body({ step }: { step: number }) {
  const [table, setTable] = useState<'profiles' | 'swipes'>('profiles');
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState<Filter>('likes');
  const [hover, setHover] = useState(-1);
  const [feature, setFeature] = useState<FeatureKey>('km');
  const [trap, setTrap] = useState<Trap>('leak');
  const [leak, setLeak] = useState(false);
  const [maxKm, setMaxKm] = useState(8);

  const pairGrid = (caption: string, hi: number[], lo: number[] = []) => (
    <Bars
      label="Grade com os 48 pares: um bloco por “A viu B”"
      caption={caption}
      rows={ROWS}
      cols={COLS}
      maxH={20}
      scale={1.9}
      heights={LIKE_HEIGHTS}
      hi={hi}
      lo={lo}
      mark={hover >= 0 ? hover : null}
      describe={describePair}
    />
  );

  const moreButton = (total: number) =>
    total > PREVIEW ? (
      <div className="row">
        <button type="button" className="button" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Ver menos' : `Ver todas as ${total} linhas`}
        </button>
      </div>
    ) : null;

  if (step === 0) {
    const swipes = showAll ? SWIPES : SWIPES.slice(0, PREVIEW);
    return (
      <StepLayout
        text={
          <>
            <p>
              Os dados desta aula são simulados, como os de um app de namoro tipo Tinder. O app não
              guarda uma “tabela de treino”: ele guarda o que acontece.
            </p>
            <ul>
              <li>
                <strong>perfis</strong>: 12 pessoas em São Paulo, com nome, idade, bairro (e a
                localização) e três interesses.
              </li>
              <li>
                <strong>swipes</strong>: um <em>registro de eventos</em>. Cada linha diz que alguém viu
                um perfil, curtiu ou não, e a que horas. Ana viu Bruno às 21h e curtiu.
              </li>
            </ul>
            <p>
              Para treinar um modelo, precisamos de <strong>uma linha por exemplo</strong>, com
              features e rótulo. No registro cru, a resposta “deu match?” nem aparece: ela depende de
              duas linhas diferentes. Montar essa tabela é o trabalho desta aula.
            </p>
          </>
        }
        figure={pairGrid('Cada bloco é um swipe; os altos e acesos tiveram like.', indexesWhere((p) => p.like))}
        lab={
          <div className="lab">
            <div className="segmented" role="tablist" aria-label="Tabela">
              <button type="button" role="tab" aria-selected={table === 'profiles'} onClick={() => setTable('profiles')}>
                perfis
              </button>
              <button type="button" role="tab" aria-selected={table === 'swipes'} onClick={() => setTable('swipes')}>
                swipes
              </button>
            </div>
            {table === 'profiles' ? (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>id</th>
                    <th>nome</th>
                    <th>idade</th>
                    <th>bairro</th>
                    <th>interesses</th>
                  </tr>
                </thead>
                <tbody>
                  {PROFILES.map((p) => (
                    <tr key={p.id}>
                      <td className="num">{p.id}</td>
                      <td>{p.name}</td>
                      <td className="num">{p.age}</td>
                      <td>{p.district}</td>
                      <td>{p.interests.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>hora</th>
                      <th>de</th>
                      <th>para</th>
                      <th>like</th>
                    </tr>
                  </thead>
                  <tbody>
                    {swipes.map((s, i) => (
                      <tr
                        key={i}
                        className={hover === i ? 'active' : undefined}
                        onPointerEnter={() => setHover(i)}
                        onPointerLeave={() => setHover(-1)}
                      >
                        <td className="num">{s.hour}h</td>
                        <td>{NAME.get(s.from)}</td>
                        <td>{NAME.get(s.to)}</td>
                        <td>{yesNo(s.like)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {moreButton(SWIPES.length)}
              </>
            )}
            <div className="readouts">
              <Readout label="perfis" value={String(PROFILES.length)} />
              <Readout label="swipes" value={String(SWIPES.length)} />
              <Readout label="likes" value={String(LIKES)} hint={`${pct(LIKES / SWIPES.length)} dos swipes`} />
            </div>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const rows = PAIRS.map((p, i) => ({ p, i })).filter(({ p }) =>
      filter === 'all' ? true : filter === 'likes' ? p.like : p.match,
    );
    const shown = showAll ? rows : rows.slice(0, PREVIEW);
    return (
      <StepLayout
        text={
          <>
            <p>
              Primeiro, escolha a <strong>unidade</strong>: o que é um exemplo? Aqui, um par “A viu B”.
              Cada swipe vira uma linha da tabela.
            </p>
            <p>
              Depois, <strong>junte</strong> (em inglês, <em>join</em>) cada swipe com o swipe de volta:
              o que B fez quando viu A. Daí sai o rótulo:
            </p>
            <Formula>deu_match = A curtiu B e B curtiu A</Formula>
            <p>
              Ana curtiu Bruno e Bruno curtiu Ana: match nas duas linhas. Bruno curtiu Isabela, mas ela
              não curtiu de volta: sem match. Se B ainda nem viu A (o “—”), também conta como não.
            </p>
          </>
        }
        figure={pairGrid('Cada bloco é um par; os acesos deram match.', MATCH_CELLS)}
        lab={
          <div className="lab">
            <div className="segmented small" role="tablist" aria-label="Filtrar pares">
              {(
                [
                  ['all', 'Todos'],
                  ['likes', 'Com like'],
                  ['matches', 'Só matches'],
                ] as const
              ).map(([k, t]) => (
                <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>
                  {t}
                </button>
              ))}
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>quem viu</th>
                  <th>quem foi visto</th>
                  <th>like</th>
                  <th>like de volta</th>
                  <th className="label-col">deu_match</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ p, i }) => (
                  <tr
                    key={i}
                    className={hover === i ? 'active' : undefined}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover(-1)}
                  >
                    <td>{p.fromName}</td>
                    <td>{p.toName}</td>
                    <td>{yesNo(p.like)}</td>
                    <td>{yesNo(p.likeBack)}</td>
                    <td className="label-col">{yesNo(p.match)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {moreButton(rows.length)}
            <div className="readouts">
              <Readout label="pares" value={String(N)} />
              <Readout label="matches" value={String(MATCHES)} hint="4 casais, cada um em 2 linhas" />
              <Readout label="taxa de match" value={pct(RATE, 1)} />
            </div>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const f = FEATURES.find((x) => x.key === feature) ?? FEATURES[0];
    if (!f) return null;
    const bins = binRates(PAIRS, f.key, f.edges);
    const best = bins.reduce((k, bn, i) => (bn.rate > (bins[k]?.rate ?? 0) ? i : k), 0);
    const S = makeScale([0, f.max], YD);
    const jitterY = (i: number) => (((i * 7) % 9) - 4) * 0.07;
    const jitterX = (i: number) => (f.key === 'common' ? (((i * 5) % 7) - 3) * 0.06 : 0);
    return (
      <StepLayout
        text={
          <>
            <p>
              Com a tabela de pares, criamos <strong>features</strong>: números que o modelo consegue
              usar, calculados a partir dos perfis de A e de B. Isso se chama{' '}
              <strong>engenharia de features</strong>.
            </p>
            <ul>
              <li>
                <strong>diferença de idade</strong>: Ana (27) e Bruno (29) dão 2 anos.
              </li>
              <li>
                <strong>distância</strong>: de Pinheiros à Vila Madalena, 1,5 km (calculada pela
                latitude e longitude).
              </li>
              <li>
                <strong>interesses em comum</strong>: música e cinema, 2.
              </li>
              <li>
                <strong>hora do swipe</strong>: 21h.
              </li>
            </ul>
            <p>
              Escolha uma feature no laboratório. Uma boa feature faz a taxa de match mudar muito de
              uma faixa para outra.
            </p>
          </>
        }
        figure={
          <Bars
            label={`Taxa de match por faixa de ${f.label}`}
            caption={`Altura = taxa de match em cada faixa de ${f.label}.`}
            rows={1}
            cols={bins.length}
            maxH={30}
            scale={2.6}
            heights={bins.map((bn) => 1 + 28 * bn.rate)}
            hi={[best]}
            describe={(i) => {
              const bn = bins[i];
              return bn ? `${f.bins[i] ?? ''} · ${bn.matches} de ${bn.n} pares · ${pct(bn.rate)}` : '';
            }}
          />
        }
        lab={
          <div className="lab">
            <div className="segmented small" role="tablist" aria-label="Feature">
              {FEATURES.map((x) => (
                <button key={x.key} type="button" role="tab" aria-selected={feature === x.key} onClick={() => setFeature(x.key)}>
                  {x.label}
                </button>
              ))}
            </div>
            <Plot
              s={S}
              xd={[0, f.max]}
              yd={YD}
              xTicks={f.ticks}
              yTicks={[0, 1]}
              fmtY={(v) => (v === 1 ? 'match' : 'não')}
              xLabel={f.unit ? `${f.label} (${f.unit})` : f.label}
              yLabel="deu match?"
              label={`Os 48 pares por ${f.label}, separados em match e não-match`}
            >
              {PAIRS.map((p, i) => (
                <circle
                  key={i}
                  className={p.match ? 'pt hi tone-healthy' : 'pt dim'}
                  cx={S.x(p[f.key] + jitterX(i))}
                  cy={S.y((p.match ? 1 : 0) + jitterY(i))}
                  r={p.match ? 4 : 3}
                />
              ))}
            </Plot>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{f.label}</th>
                  <th>pares</th>
                  <th>matches</th>
                  <th className="label-col">taxa</th>
                </tr>
              </thead>
              <tbody>
                {bins.map((bn, i) => (
                  <tr key={i} className={i === best ? 'active' : undefined}>
                    <td>{f.bins[i]}</td>
                    <td className="num">{bn.n}</td>
                    <td className="num">{bn.matches}</td>
                    <td className="num label-col">{bn.n ? pct(bn.rate) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="lab-note">Na média, {pct(RATE, 1)} dos pares dão match.</p>
          </div>
        }
      />
    );
  }

  const sample = withinKm(PAIRS, maxKm);
  const sampleMax = sample.reduce((m, p) => Math.max(m, p.km), 0);
  const rule = leak ? leakyRule : honestRule;
  const acc = ruleAccuracy(PAIRS, rule);
  const figure =
    trap === 'leak'
      ? pairGrid('Acesos: os pares que a regra chama de match.', indexesWhere((p) => rule(p)))
      : trap === 'imbalance'
        ? pairGrid(`Só ${MATCHES} dos ${N} blocos estão acesos: os matches.`, MATCH_CELLS)
        : pairGrid(
            `Apagados: os pares a mais de ${fmt(maxKm, 1)} km, que o app nem mostrou.`,
            indexesWhere((p) => p.match && p.km <= maxKm),
            indexesWhere((p) => p.km > maxKm),
          );

  return (
    <StepLayout
      text={
        <>
          <p>Três armadilhas comuns ao montar uma base:</p>
          <ul>
            <li>
              <strong>Vazamento de dados</strong>: a coluna <code>trocaram_mensagens</code> só existe
              depois do match. Com ela, o modelo “acerta 100%”, mas na hora do swipe ela ainda não
              existe. Pergunte sempre: eu teria esse dado no momento de prever?
            </li>
            <li>
              <strong>Desbalanceamento</strong>: só {pct(RATE)} dos pares dão match. Chutar “nunca dá
              match” já acerta {pct(1 - RATE)} e não serve para nada.
            </li>
            <li>
              <strong>Viés de amostra</strong>: o app só mostra perfis próximos, então quase não há
              pares distantes nos dados. O modelo não aprende nada sobre eles.
            </li>
          </ul>
          <Callout title="Acurácia">
            <p>
              Acurácia é a fração de pares em que a previsão acerta. Ela engana em dados
              desbalanceados; numa aula futura vemos métricas melhores.
            </p>
          </Callout>
        </>
      }
      figure={figure}
      lab={
        <div className="lab">
          <div className="segmented small" role="tablist" aria-label="Armadilha">
            {(
              [
                ['leak', 'Vazamento'],
                ['imbalance', 'Desbalanceamento'],
                ['sample', 'Viés de amostra'],
              ] as const
            ).map(([k, t]) => (
              <button key={k} type="button" role="tab" aria-selected={trap === k} onClick={() => setTrap(k)}>
                {t}
              </button>
            ))}
          </div>
          {trap === 'leak' ? (
            <>
              <div className="row">
                <button type="button" className={leak ? 'button primary' : 'button'} onClick={() => setLeak(!leak)}>
                  {leak ? 'Tirar trocaram_mensagens' : 'Usar trocaram_mensagens'}
                </button>
              </div>
              <div className="readouts">
                <Readout
                  label="regra"
                  value={leak ? 'trocaram mensagens' : '≥ 2 interesses e ≤ 6,5 km'}
                />
                <Readout label="acurácia" value={pct(acc, 1)} tone={leak ? 'critical' : 'healthy'} hint={leak ? 'bom demais para ser verdade' : 'honesta'} />
              </div>
              <p className={leak ? 'lab-note tone-text-critical' : 'lab-note'}>
                {leak
                  ? 'Vazamento: as conversas nascem do match. No momento do swipe essa coluna está vazia.'
                  : 'Só usa o que o app sabe na hora do swipe: perfis e distância.'}
              </p>
            </>
          ) : trap === 'imbalance' ? (
            <>
              <div className="readouts">
                <Readout label="matches" value={`${MATCHES} de ${N}`} hint={pct(RATE, 1)} />
                <Readout label="“nunca dá match”" value={pct(1 - RATE, 1)} tone="pressured" hint="de acurácia" />
                <Readout label="matches achados" value="0" tone="critical" hint={`de ${MATCHES}`} />
              </div>
              <p className="lab-note">
                Num app de verdade a taxa é ainda menor, e a acurácia do chute fica perto de 100%.
              </p>
            </>
          ) : (
            <>
              <div className="controls">
                <Slider label="raio" value={maxKm} min={2} max={30} step={0.5} onChange={setMaxKm} display={`${fmt(maxKm, 1)} km`} />
              </div>
              <div className="readouts">
                <Readout label="pares na base" value={`${sample.length} de ${N}`} />
                <Readout
                  label="taxa de match"
                  value={pct(matchRate(sample), 1)}
                  tone={Math.abs(matchRate(sample) - RATE) > 0.05 ? 'pressured' : 'ok'}
                  hint={`no total: ${pct(RATE, 1)}`}
                />
                <Readout label="maior distância vista" value={`${fmt(sampleMax, 1)} km`} />
              </div>
              <p className="lab-note">
                Com raio de {fmt(maxKm, 1)} km, o modelo nunca vê um par a {fmt(maxKm + 5, 0)} km e não
                tem como saber o que acontece lá.
              </p>
            </>
          )}
        </div>
      }
    />
  );
}

export const lesson4: LessonDef = {
  id: 'base-de-dados',
  title: 'Montando uma base de dados',
  summary: 'Do registro cru de um app de namoro à tabela de treino: unidade, rótulo, features e armadilhas.',
  minutes: 11,
  steps: ['Eventos crus', 'Uma linha por par', 'Criando features', 'Armadilhas'],
  quiz: [
    {
      q: 'Por que o registro de swipes ainda não é uma tabela de treino?',
      options: [
        'Porque tem poucas linhas',
        'Porque o rótulo “deu match” depende de duas linhas (a ida e a volta) e ainda não existe como coluna',
        'Porque swipes não são dados numéricos',
        'Porque falta separar treino e teste',
      ],
      answer: 1,
      why: 'Cada linha do registro é um evento. O exemplo (o par) e o rótulo (like dos dois lados) só aparecem depois de juntar a ida com a volta.',
    },
    {
      q: 'Um modelo que usa a coluna “trocaram_mensagens” acerta 100% dos matches. O que está acontecendo?',
      options: [
        'O modelo é excelente e pode ir para produção',
        'Faltam dados de treino',
        'Vazamento: a coluna só existe depois do match, então não estará disponível na hora de prever',
        'Desbalanceamento das classes',
      ],
      answer: 2,
      why: 'Mensagens são consequência do match. Na hora do swipe essa informação não existe; o modelo “colou” a resposta.',
    },
    {
      q: 'Só 17% dos pares dão match. Um modelo que sempre diz “não dá match” tem acurácia de cerca de…',
      options: ['17%', '50%', '0%', '83%'],
      answer: 3,
      why: 'Ele acerta todos os 83% de pares sem match e erra todos os matches: acurácia alta, utilidade zero.',
    },
  ],
  python: python4,
  challenge: challenge4,
  Body,
};
