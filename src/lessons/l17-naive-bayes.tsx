import { useId, useState } from 'react';
import {
  MAX_CHARS,
  MODEL,
  TEST,
  TRAIN,
  accuracy,
  countOf,
  explain,
  oneWord,
  prior,
  tokenize,
  topWords,
  type WordRow,
} from '../data/bayes';
import { Bars } from '../figures/Bars';
import { Readout, type Tone } from '../labs/Plot';
import { Callout, Formula, StepLayout } from './StepLayout';
import { challenge17, python17 } from './py/l17';
import type { LessonDef } from './types';

const N_TRAIN = TRAIN.length;
const N_SCAM = TRAIN.filter((m) => m.scam).length;
const V = MODEL.vocab.length;
const TOP = topWords(MODEL, 12);
const TRAIN_TOKENS = TRAIN.map((m) => tokenize(m.text));
const MAX_TOKENS = Math.max(...TRAIN_TOKENS.map((t) => t.length));
const SAMPLE = 'Oi MÃE, troquei de número!';
const BAYES_WORDS = ['link', 'pix', 'numero', 'mae', 'hoje', 'clique', 'reuniao'];
const PRESETS = [
  'oi mãe, meu número novo é este, me manda um pix',
  'seu pix foi bloqueado, clique aqui',
  'segue o link da reunião',
  'mãe, clique no link da reunião',
];
const FIG_COLS = 12;
const TEST_EXPLAINED = TEST.map((m) => explain(MODEL, m.text));
const TEST_ACC = accuracy(MODEL, TEST);

const pct = (v: number, d = 0) => `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
const fmt = (v: number, d: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${fmt(Math.abs(v), 2)}`;
const probTone = (p: number | null): Tone => (p === null ? 'pressured' : p > 0.5 ? 'critical' : 'healthy');
const verdict = (p: number | null) => (p === null ? 'sem resposta' : p > 0.5 ? 'golpe' : 'normal');

/** As palavras que mais puxam a mensagem para o lado que ela foi classificada. */
function strongest(rows: WordRow[], scam: boolean): string[] {
  const seen = new Set<string>();
  return [...rows]
    .filter((r) => r.logRatio !== null && (scam ? r.logRatio > 0 : r.logRatio < 0))
    .sort((a, b) => Math.abs(b.logRatio ?? 0) - Math.abs(a.logRatio ?? 0))
    .filter((r) => (seen.has(r.word) ? false : (seen.add(r.word), true)))
    .slice(0, 3)
    .map((r) => r.word);
}

function Body({ step }: { step: number }) {
  const [word, setWord] = useState('link');
  const [bayesWord, setBayesWord] = useState('link');
  const [text, setText] = useState(PRESETS[0] ?? '');
  const [laplace, setLaplace] = useState(true);
  const [testIdx, setTestIdx] = useState(3);
  const inputId = useId();

  if (step === 0) {
    const has = TRAIN_TOKENS.flatMap((t, i) => (t.includes(word) ? [i] : []));
    return (
      <StepLayout
        text={
          <>
            <p>
              “Oi mãe, troquei de número.” “Seu pix foi bloqueado, clique no link.” Golpes assim chegam
              todo dia no WhatsApp. Temos {N_TRAIN} mensagens inventadas, {N_SCAM} golpes e{' '}
              {N_TRAIN - N_SCAM} normais. Dá para ensinar um modelo a desconfiar?
            </p>
            <p>
              Na aula 10, o neurônio do spam olhava três features que <em>nós</em> escolhemos (links,
              isca, contato). O <strong>Naive Bayes</strong> olha <strong>todas as palavras</strong> e só
              faz uma coisa: <strong>conta</strong> quantas vezes cada uma aparece em golpes e em
              mensagens normais.
            </p>
            <p>
              Antes de contar, o texto vira uma lista de palavras: minúsculas, sem acento, sem
              pontuação. “{SAMPLE}” vira {tokenize(SAMPLE).join(', ')}.
            </p>
            <p className="muted">Escolha uma palavra e veja onde ela aparece mais.</p>
          </>
        }
        figure={
          <Bars
            label={`As ${N_TRAIN} mensagens do treino; a altura é o número de palavras`}
            caption={`Golpe e normal alternados, um bloco por mensagem. Acesas: as ${has.length} mensagens com “${word}”.`}
            rows={5}
            cols={8}
            maxH={30}
            scale={2}
            heights={TRAIN_TOKENS.map((t) => 3 + (27 * t.length) / MAX_TOKENS)}
            hi={has}
            describe={(i) => {
              const m = TRAIN[i];
              return m ? `${m.scam ? 'golpe' : 'normal'} · ${m.text}` : '';
            }}
          />
        }
        lab={
          <div className="lab">
            <table className="data-table">
              <thead>
                <tr>
                  <th>palavra</th>
                  <th>em golpes</th>
                  <th>em normais</th>
                </tr>
              </thead>
              <tbody>
                {TOP.map((w) => (
                  <tr key={w} className={w === word ? 'active' : undefined}>
                    <td>
                      <button type="button" className="link-button" aria-pressed={w === word} onClick={() => setWord(w)}>
                        {w}
                      </button>
                    </td>
                    <td className="num">{countOf(MODEL, w, 'scam')}</td>
                    <td className="num">{countOf(MODEL, w, 'normal')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="readouts">
              <Readout label="palavras em golpes" value={String(MODEL.totals.scam)} />
              <Readout label="palavras em normais" value={String(MODEL.totals.normal)} />
              <Readout label="vocabulário" value={String(V)} hint="palavras diferentes" />
            </div>
            <p className="lab-note">
              “{word}”: {countOf(MODEL, word, 'scam')} vez(es) em golpes, {countOf(MODEL, word, 'normal')} em
              normais. Palavras como “de” e “no” aparecem nos dois lados e quase não ajudam.
            </p>
          </div>
        }
      />
    );
  }

  if (step === 1) {
    const o = oneWord(MODEL, bayesWord);
    const certain = o.posterior === 0 || o.posterior === 1;
    const probs = BAYES_WORDS.map((w) => oneWord(MODEL, w));
    const top = Math.max(...probs.flatMap((p) => [p.pScam, p.pNormal]));
    const sel = BAYES_WORDS.indexOf(bayesWord);
    return (
      <StepLayout
        text={
          <>
            <p>
              Chegou uma mensagem com “link”. Qual a chance de ser golpe? A <strong>regra de Bayes</strong>{' '}
              junta duas coisas: quanto golpe existe <em>antes</em> de ler (a chance <strong>a priori</strong>)
              e o quanto essa palavra é mais comum em golpe do que em mensagem normal.
            </p>
            <Formula>
              P(golpe | link) = P(golpe) · P(link | golpe)
              <br />÷ [P(golpe) · P(link | golpe) + P(normal) · P(link | normal)]
            </Formula>
            <p>
              P(link | golpe) é “de cada palavra escrita em golpes, quantas são ‘link’”: {countOf(MODEL, 'link', 'scam')}{' '}
              de {MODEL.totals.scam}. É a contagem do passo anterior virando chance.
            </p>
            <p className="muted">
              Troque a palavra. Repare no que acontece com “clique” e “reuniao”, que só aparecem de um lado.
            </p>
          </>
        }
        figure={
          <Bars
            label="Chance de cada palavra: fileira de trás em golpes, da frente em normais"
            caption={`Altura = P(palavra | classe). Acesa: “${bayesWord}” nas duas classes.`}
            rows={2}
            cols={BAYES_WORDS.length}
            maxH={30}
            scale={2.6}
            heights={[...probs.map((p) => 1 + (29 * p.pScam) / top), ...probs.map((p) => 1 + (29 * p.pNormal) / top)]}
            hi={[sel, BAYES_WORDS.length + sel]}
            describe={(i) => {
              const k = i % BAYES_WORDS.length;
              const p = probs[k];
              const golpe = i < BAYES_WORDS.length;
              return p ? `${BAYES_WORDS[k]} · em ${golpe ? 'golpes' : 'normais'} ${pct(golpe ? p.pScam : p.pNormal, 1)}` : '';
            }}
          />
        }
        lab={
          <div className="lab">
            <div className="segmented small" role="group" aria-label="Palavra">
              {BAYES_WORDS.map((w) => (
                <button key={w} type="button" aria-pressed={w === bayesWord} onClick={() => setBayesWord(w)}>
                  {w}
                </button>
              ))}
            </div>
            <div className="readouts">
              <Readout label="P(golpe)" value={pct(o.prior)} hint="a priori" />
              <Readout
                label={`P(${bayesWord} | golpe)`}
                value={pct(o.pScam, 1)}
                hint={`${countOf(MODEL, bayesWord, 'scam')} de ${MODEL.totals.scam}`}
              />
              <Readout
                label={`P(${bayesWord} | normal)`}
                value={pct(o.pNormal, 1)}
                hint={`${countOf(MODEL, bayesWord, 'normal')} de ${MODEL.totals.normal}`}
              />
            </div>
            <div className="readouts">
              <Readout
                label={`P(golpe | ${bayesWord})`}
                value={o.posterior === null ? '—' : pct(o.posterior, 1)}
                tone={certain ? 'pressured' : probTone(o.posterior)}
                hint={certain ? 'certeza demais' : verdict(o.posterior)}
              />
            </div>
            <p className={`lab-note${certain ? ' tone-text-pressured' : ''}`}>
              {certain
                ? `“${bayesWord}” nunca apareceu ${o.posterior === 1 ? 'numa mensagem normal' : 'num golpe'}, então a conta dá ${pct(o.posterior ?? 0)}. Certeza absoluta a partir de ${N_TRAIN} mensagens? O próximo passo conserta.`
                : `Metade do treino é golpe, então a priori é 50%. A palavra empurra para ${pct(o.posterior ?? 0, 1)}.`}
            </p>
          </div>
        }
      />
    );
  }

  if (step === 2) {
    const typed = text.slice(0, MAX_CHARS);
    const e = explain(MODEL, typed, laplace ? 1 : 0);
    const shown = e.rows.slice(0, FIG_COLS);
    const sum = e.rows.reduce((s, r) => s + (r.logRatio ?? 0), 0);
    const zeroed = e.rows.some((r) => r.logRatio === null);
    const priorGap = e.logPrior.scam - e.logPrior.normal;
    return (
      <StepLayout
        text={
          <>
            <p>
              Uma mensagem tem várias palavras. O truque <strong>ingênuo</strong> (naive): fingir que elas
              são independentes e simplesmente <strong>multiplicar</strong> as chances, palavra por palavra.
              “Pix” e “urgente” andam juntos, mas o modelo nem liga, e mesmo assim funciona bem.
            </p>
            <Formula>
              P(golpe | msg) ∝ P(golpe) · P(p₁ | golpe) · P(p₂ | golpe) · …
              <br />
              P(p | golpe) = (contagem + 1) / (palavras em golpes + {V})
            </Formula>
            <p>
              Dois consertos. A <strong>suavização de Laplace</strong> soma 1 em toda contagem: palavra que
              nunca apareceu numa classe fica pequena, mas não zera a conta inteira. E o{' '}
              <strong>log</strong>: multiplicar muitas chances pequenas dá 0,0000… que o computador
              arredonda para 0; somar logs não. Cada palavra vira <em>pontos</em>: log P(p|golpe) − log
              P(p|normal).
            </p>
            <p className="muted">
              Escolha uma mensagem ou digite a sua. Desligue o Laplace e veja a conta quebrar.
            </p>
          </>
        }
        figure={
          <Bars
            label="Pontos de cada palavra da mensagem: a altura é o quanto ela pesa"
            caption="Acesas: palavras que puxam para golpe. Apagadas: para normal. Até 12 palavras."
            rows={1}
            cols={FIG_COLS}
            maxH={30}
            scale={2}
            heights={Array.from({ length: FIG_COLS }, (_, i) => {
              const r = shown[i];
              if (!r) return 0;
              return r.logRatio === null ? 30 : 2 + Math.min(28, 12 * Math.abs(r.logRatio));
            })}
            hi={shown.flatMap((r, i) => ((r.logRatio === null ? r.pNormal === 0 : r.logRatio > 0) ? [i] : []))}
            lo={shown.flatMap((r, i) => ((r.logRatio === null ? r.pScam === 0 : r.logRatio < 0) ? [i] : []))}
            describe={(i) => {
              const r = shown[i];
              return r ? `${r.word} · ${r.logRatio === null ? 'zera uma classe' : `${signed(r.logRatio)} pontos`}` : '';
            }}
          />
        }
        lab={
          <div className="lab">
            <div className="segmented small" role="group" aria-label="Mensagem pronta">
              {PRESETS.map((p, i) => (
                <button key={p} type="button" aria-pressed={text === p} onClick={() => setText(p)}>
                  exemplo {i + 1}
                </button>
              ))}
            </div>
            <div className="tutor-input">
              <label className="sr-only" htmlFor={inputId}>
                Mensagem para classificar
              </label>
              <textarea
                id={inputId}
                value={text}
                maxLength={MAX_CHARS}
                rows={2}
                placeholder="digite uma mensagem"
                onChange={(ev) => setText(ev.target.value.slice(0, MAX_CHARS))}
              />
            </div>
            <div className="segmented small" role="group" aria-label="Suavização de Laplace">
              <button type="button" aria-pressed={laplace} onClick={() => setLaplace(true)}>
                com Laplace
              </button>
              <button type="button" aria-pressed={!laplace} onClick={() => setLaplace(false)}>
                sem Laplace
              </button>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>palavra</th>
                  <th>golpe</th>
                  <th>normal</th>
                  <th>P(p|golpe)</th>
                  <th>P(p|normal)</th>
                  <th className="label-col">pontos</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>a priori</td>
                  <td className="num">{MODEL.docs.scam}</td>
                  <td className="num">{MODEL.docs.normal}</td>
                  <td className="num">{pct(prior(MODEL, 'scam'))}</td>
                  <td className="num">{pct(prior(MODEL, 'normal'))}</td>
                  <td className="num label-col">{signed(priorGap)}</td>
                </tr>
                {e.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.word}</td>
                    <td className="num">{r.scamCount}</td>
                    <td className="num">{r.normalCount}</td>
                    <td className="num">{fmt(r.pScam, 4)}</td>
                    <td className="num">{fmt(r.pNormal, 4)}</td>
                    <td
                      className={`num label-col tone-text-${r.logRatio === null ? 'pressured' : r.logRatio > 0 ? 'critical' : 'healthy'}`}
                    >
                      {r.logRatio === null ? 'zera' : signed(r.logRatio)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {e.unknown.length > 0 ? (
              <>
                <p className="lab-note">Nunca vistas no treino, ignoradas (não mudam nada):</p>
                <ul className="chip-list">
                  {e.unknown.map((w, i) => (
                    <li key={i} className="chip off">
                      {w}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <div className="readouts">
              <Readout label="soma dos pontos" value={zeroed ? '—' : signed(priorGap + sum)} hint="> 0: golpe" />
              <Readout
                label="P(golpe)"
                value={e.pScam === null ? '0 ÷ 0' : pct(e.pScam, 1)}
                tone={probTone(e.pScam)}
                hint={verdict(e.pScam)}
              />
            </div>
            <p className={`lab-note${zeroed ? ' tone-text-pressured' : ''}`}>
              {e.pScam === null
                ? 'Sem Laplace, uma palavra zerou golpe e outra zerou normal: as duas contas dão 0 e não há resposta.'
                : zeroed
                  ? `Sem Laplace, uma palavra que nunca apareceu de um lado decide tudo sozinha: ${pct(e.pScam)}, sem olhar o resto.`
                  : e.rows.length === 0
                    ? 'Nenhuma palavra conhecida: sobra só a chance a priori, 50%.'
                    : `P(golpe) = 1 / (1 + e^(−pontos)). Cada palavra conta, nenhuma decide sozinha.`}
            </p>
          </div>
        }
      />
    );
  }

  const sel = TEST[testIdx];
  const selE = TEST_EXPLAINED[testIdx];
  const selScam = (selE?.pScam ?? 0) > 0.5;
  const ok = sel ? selScam === sel.scam : false;
  return (
    <StepLayout
      text={
        <>
          <p>
            No scikit-learn são duas peças: <code>CountVectorizer</code> transforma o texto em contagens e{' '}
            <code>MultinomialNB</code> faz exatamente a conta do passo anterior. Treinar é{' '}
            <strong>contar palavras numa passada só</strong>: milissegundos para milhares de
            mensagens, segundos para milhões. Prever é somar pontos.
          </p>
          <p>
            Nas {TEST.length} mensagens de teste, acertou {pct(TEST_ACC)}. Os erros ensinam: “número” e
            “para” aparecem mais em golpe, então “mandei no grupo o número do encanador” e “o médico
            remarcou a consulta para quinta” pareceram golpe. O modelo só vê palavras soltas: não entende ordem, nem “não”.
          </p>
          <Callout title="Quando usar">
            <p>
              Texto (spam, golpe, assunto de chamado), base pequena, muitas palavras e pressa: é o primeiro
              modelo a testar. Diferente do neurônio da aula 10, ninguém escolhe features à mão. Só não
              confie no número: 99,9% do Naive Bayes é exagerado, porque ele conta a mesma pista várias
              vezes. Para decidir, olhe as métricas da aula 8.
            </p>
          </Callout>
        </>
      }
      figure={
        <Bars
          label={`As ${TEST.length} mensagens de teste; a altura é a chance de golpe`}
          caption="Acesas: acertos. Apagadas: erros. O ponto é a mensagem escolhida."
          rows={1}
          cols={TEST.length}
          maxH={30}
          scale={2.8}
          heights={TEST_EXPLAINED.map((e) => 2 + 28 * (e.pScam ?? 0))}
          hi={TEST.flatMap((m, i) => (((TEST_EXPLAINED[i]?.pScam ?? 0) > 0.5) === m.scam ? [i] : []))}
          lo={TEST.flatMap((m, i) => (((TEST_EXPLAINED[i]?.pScam ?? 0) > 0.5) === m.scam ? [] : [i]))}
          mark={testIdx}
          describe={(i) => {
            const m = TEST[i];
            return m ? `${m.text} · P(golpe) ${pct(TEST_EXPLAINED[i]?.pScam ?? 0, 1)}` : '';
          }}
        />
      }
      lab={
        <div className="lab">
          <table className="data-table">
            <thead>
              <tr>
                <th>mensagem</th>
                <th>é golpe?</th>
                <th>P(golpe)</th>
                <th className="label-col">decisão</th>
              </tr>
            </thead>
            <tbody>
              {TEST.map((m, i) => {
                const p = TEST_EXPLAINED[i]?.pScam ?? 0;
                const right = p > 0.5 === m.scam;
                return (
                  <tr key={i} className={i === testIdx ? 'active' : undefined}>
                    <td>
                      <button type="button" className="link-button" aria-pressed={i === testIdx} onClick={() => setTestIdx(i)}>
                        {m.text}
                      </button>
                    </td>
                    <td className="num">{m.scam ? 'sim' : 'não'}</td>
                    <td className="num">{pct(p, 1)}</td>
                    <td className={`num label-col tone-text-${right ? 'healthy' : 'critical'}`}>
                      {verdict(p)} {right ? '✓' : '✗'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="readouts">
            <Readout label="acerto no teste" value={pct(TEST_ACC)} tone={TEST_ACC >= 0.75 ? 'healthy' : 'pressured'} />
            <Readout label="vocabulário" value={String(V)} hint="colunas do CountVectorizer" />
          </div>
          {sel && selE ? (
            <p className={`lab-note tone-text-${ok ? 'healthy' : 'critical'}`}>
              {ok ? 'Acertou' : 'Errou'}: o que mais puxou para {selScam ? 'golpe' : 'normal'} foi{' '}
              {strongest(selE.rows, selScam).join(', ') || 'a chance a priori'}.
            </p>
          ) : null}
        </div>
      }
    />
  );
}

export const lesson17: LessonDef = {
  id: 'naive-bayes',
  title: 'Naive Bayes',
  summary: 'Pegar golpe no WhatsApp contando palavras: regra de Bayes, suposição ingênua, suavização de Laplace e log.',
  minutes: 12,
  steps: ['Contando palavras', 'A regra de Bayes', 'Ingênuo, suavizado e em log', 'Na prática'],
  quiz: [
    {
      q: 'O que o Naive Bayes faz para “treinar” com as mensagens?',
      options: [
        'Ajusta pesos com gradiente descendente, como o neurônio da aula 10',
        'Conta quantas vezes cada palavra aparece em golpes e em mensagens normais',
        'Testa todos os cortes de todas as palavras, como uma árvore',
        'Guarda as mensagens e compara com as mais parecidas',
      ],
      answer: 1,
      why: 'Treinar é contar numa passada só; as contagens viram chances P(palavra | classe). Por isso é tão rápido.',
    },
    {
      q: '“Clique” nunca apareceu numa mensagem normal do treino. Sem suavização, o que acontece com “clique na reunião”?',
      options: [
        'Nada: a palavra é ignorada',
        'A chance de normal vira 0, e uma palavra sozinha decide a mensagem inteira',
        'O modelo dá 50% para cada lado',
        'O log resolve sozinho, sem precisar de Laplace',
      ],
      answer: 1,
      why: 'Multiplicar por P(clique | normal) = 0 zera tudo; e “reunião” zera golpe: 0 ÷ 0. Laplace soma 1 a cada contagem e nenhuma chance vira 0.',
    },
    {
      q: 'Por que o modelo soma logs em vez de multiplicar as chances?',
      options: [
        'Porque log deixa o modelo mais preciso que a conta exata',
        'Porque o scikit-learn não sabe multiplicar',
        'Porque multiplicar muitas chances pequenas dá um número tão perto de 0 que o computador arredonda para 0',
        'Porque assim as palavras deixam de ser independentes',
      ],
      answer: 2,
      why: 'log(a·b) = log a + log b: a decisão é a mesma, mas somar números como −5 e −7 não some no arredondamento.',
    },
  ],
  python: python17,
  challenge: challenge17,
  Body,
};
