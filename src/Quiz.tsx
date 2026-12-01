import { useCallback, useEffect, useRef, useState } from 'react';
import { CompletionDialog } from './CompletionDialog';
import type { LessonDef } from './lessons/types';
import { CodeEditor } from './py/CodeEditor';
import { markChallenge, markDone, useProgress } from './progress';

export function Quiz({ lesson, next }: { lesson: LessonDef; next?: { href: string; title: string } }) {
  const [picks, setPicks] = useState<Record<number, number>>({});
  const progress = useProgress();
  const challengeDone = progress[lesson.id]?.challenge ?? false;
  const right = lesson.quiz.filter((q, i) => picks[i] === q.answer).length;
  const allRight = right === lesson.quiz.length;
  const [celebrate, setCelebrate] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const resultFocus = useCallback(() => resultRef.current?.querySelector<HTMLElement>('a') ?? resultRef.current, []);
  useEffect(() => {
    // O modal abre só na conclusão nova: revisitar uma aula concluída não abre de novo.
    if (allRight && markDone(lesson.id)) setCelebrate(true);
  }, [allRight, lesson.id]);

  return (
    <div className="quiz">
      <p className="muted">
        {lesson.quiz.length} perguntas rápidas. Acerte todas para concluir a aula.
      </p>
      <ol>
        {lesson.quiz.map((q, i) => {
          const pick = picks[i];
          return (
            <li key={i} className="quiz-q">
              <p className="quiz-prompt">{q.q}</p>
              <div className="quiz-options" role="radiogroup" aria-label={q.q}>
                {q.options.map((o, j) => {
                  const chosen = pick === j;
                  const cls = chosen ? (j === q.answer ? 'opt is-right' : 'opt is-wrong') : 'opt';
                  return (
                    <button
                      key={j}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      className={cls}
                      onClick={() => setPicks({ ...picks, [i]: j })}
                    >
                      <span className="opt-key num">{String.fromCharCode(65 + j)}</span>
                      {o}
                    </button>
                  );
                })}
              </div>
              {pick !== undefined ? (
                <p className={pick === q.answer ? 'quiz-why ok' : 'quiz-why bad'}>
                  {pick === q.answer ? 'Isso. ' : 'Ainda não. '}
                  {pick === q.answer ? q.why : 'Tente outra opção.'}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div ref={resultRef} tabIndex={-1} className={allRight ? 'quiz-result done' : 'quiz-result'}>
        <span className="num">
          {right} / {lesson.quiz.length}
        </span>
        {allRight ? (
          <>
            <span>Aula concluída.</span>
            {next ? (
              <a className="button primary" href={next.href}>
                Próxima: {next.title} →
              </a>
            ) : (
              <span className="muted">Você terminou todas as aulas disponíveis.</span>
            )}
          </>
        ) : null}
      </div>

      {celebrate ? (
        <CompletionDialog lessonTitle={lesson.title} {...(next ? { next } : {})} onClose={() => setCelebrate(false)} fallbackFocus={resultFocus} />
      ) : null}

      <section className="challenge" aria-labelledby="challenge-title">
        <h4 id="challenge-title">
          Desafio em Python <span className="muted">· opcional</span>
          {challengeDone ? <span className="badge">✓ resolvido</span> : null}
        </h4>
        <p>{lesson.challenge.prompt}</p>
        <CodeEditor
          storageKey={`${lesson.id}/desafio`}
          initial={lesson.challenge.starter}
          test={lesson.challenge.test}
          runLabel="Rodar e testar"
          onResult={(r) => {
            if (!r.error && !r.stopped) markChallenge(lesson.id);
          }}
        />
      </section>
    </div>
  );
}
