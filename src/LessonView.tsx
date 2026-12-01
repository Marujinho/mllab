import { useCallback, useEffect, useState } from 'react';
import { COURSE, LESSONS, lessonById, moduleOf } from './lessons/course';
import { resetAll } from './account/client';
import { markSeen, useProgress } from './progress';
import { readSidebar, storeSidebar } from './sidebar';
import { StepCode } from './lessons/StepLayout';
import { Quiz } from './Quiz';
import { hrefOf } from './routes';
import { TutorPanel } from './tutor/TutorPanel';

const pad = (n: number) => String(n).padStart(2, '0');

function Sidebar({ currentId, onHide }: { currentId: string; onHide: () => void }) {
  const progress = useProgress();
  const total = LESSONS.length;
  const done = LESSONS.filter((l) => progress[l.id]?.done).length;
  const [resetError, setResetError] = useState(false);
  return (
    <nav id="course" className="course" aria-label="Trilha do curso">
      <div className="course-head">
        <span>Curso</span>
        <span className="muted num">{total} aulas</span>
        <button type="button" className="link-button" aria-label="esconder a trilha do curso" onClick={onHide}>
          esconder
        </button>
      </div>
      <ol className="modules">
        {COURSE.map((m, mi) => {
          const mDone = m.lessons.filter((l) => progress[l.id]?.done).length;
          return (
            <li key={m.id} className={m.lessons.length ? 'module' : 'module soon'}>
              <div className="module-title">
                <span>
                  <span className="num">{pad(mi + 1)}.</span> {m.title}
                </span>
                <span className="num muted">
                  {m.lessons.length ? `${mDone}/${m.lessons.length}` : 'em breve'}
                </span>
              </div>
              <ol className="lessons">
                {m.lessons.map((l) => {
                  const state = progress[l.id]?.done ? 'done' : progress[l.id]?.seen.length ? 'started' : 'new';
                  return (
                    <li key={l.id}>
                      <a
                        href={hrefOf({ screen: 'lesson', lessonId: l.id, step: 0 })}
                        aria-current={l.id === currentId ? 'page' : undefined}
                        className={`lesson-link ${state}`}
                      >
                        <span className="lesson-mark" aria-hidden="true" />
                        {l.title}
                        <span className="sr-only">
                          {state === 'done' ? ' (concluída)' : state === 'started' ? ' (em andamento)' : ''}
                        </span>
                      </a>
                    </li>
                  );
                })}
                {(m.soon ?? []).map((t) => (
                  <li key={t} className="lesson-link soon">
                    <span className="lesson-mark" aria-hidden="true" />
                    {t}
                  </li>
                ))}
              </ol>
            </li>
          );
        })}
      </ol>
      <div className="course-foot">
        <span>Progresso</span>
        <span className="meter" aria-hidden="true">
          <span style={{ width: `${(done / total) * 100}%` }} />
        </span>
        <span className="num">
          {done} / {total}
        </span>
        {done > 0 ? (
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setResetError(false);
              void resetAll().then((ok) => setResetError(!ok));
            }}
          >
            zerar
          </button>
        ) : null}
        {resetError ? (
          <span className="course-error" role="alert">
            Não deu para zerar agora.
          </span>
        ) : null}
      </div>
    </nav>
  );
}

export function LessonView({ lessonId, step }: { lessonId: string; step: number }) {
  const lesson = lessonById(lessonId);
  const progress = useProgress();
  const [tutorOpen, setTutorOpen] = useState(false);
  const closeTutor = useCallback(() => {
    setTutorOpen(false);
    requestAnimationFrame(() => document.getElementById('tutor-launcher')?.focus());
  }, []);
  const [courseOpen, setCourseOpen] = useState(() => readSidebar() === 'open');
  const setCourse = (open: boolean) => {
    storeSidebar(open ? 'open' : 'closed');
    setCourseOpen(open);
  };
  const hideCourse = () => {
    setCourse(false);
    requestAnimationFrame(() => document.getElementById('course-launcher')?.focus());
  };

  useEffect(() => {
    // O passo da URL é limitado à aula (#aula-x-0 ou #aula-x-99 não viram passo -1 ou 98).
    if (lesson) markSeen(lesson.id, Math.min(Math.max(step, 0), lesson.steps.length));
    document.querySelector('main')?.scrollTo({ top: 0 });
  }, [lesson, step]);

  if (!lesson) {
    return (
      <section className="home">
        <h2>Aula não encontrada</h2>
        <a className="button" href={hrefOf({ screen: 'home' })}>
          Voltar ao início
        </a>
      </section>
    );
  }

  const idx = LESSONS.indexOf(lesson);
  const mod = moduleOf(lesson.id);
  const nextLesson = LESSONS[idx + 1];
  const quizStep = lesson.steps.length;
  const s = Math.min(Math.max(step, 0), quizStep);
  const titles = [...lesson.steps, 'Checagem'];
  const seen = progress[lesson.id]?.seen ?? [];
  const href = (n: number) => hrefOf({ screen: 'lesson', lessonId: lesson.id, step: n });
  const { Body } = lesson;

  return (
    <div className={`course-layout${tutorOpen ? ' tutor-open' : ''}${courseOpen ? '' : ' course-hidden'}`}>
      {courseOpen ? <Sidebar currentId={lesson.id} onHide={hideCourse} /> : null}
      <article className="lesson" aria-labelledby="lesson-title">
        <header className="lesson-head">
          <p className="eyebrow num">
            {mod?.title} · aula {pad(idx + 1)} · {lesson.minutes} min
          </p>
          <div className="lesson-title-row">
            <h2 id="lesson-title">{lesson.title}</h2>
            <div className="lesson-actions">
              <button
                id="course-launcher"
                type="button"
                className="button"
                aria-expanded={courseOpen}
                aria-controls="course"
                onClick={() => setCourse(!courseOpen)}
              >
                Trilha
              </button>
              <button
                id="tutor-launcher"
                type="button"
                className="button"
                aria-expanded={tutorOpen}
                aria-controls="tutor"
                onClick={() => setTutorOpen(!tutorOpen)}
              >
                Tirar dúvida
              </button>
            </div>
          </div>
          <p className="muted">{lesson.summary}</p>
        </header>

        <div className="lesson-panel">
          <h3 className="step-title">
            <span className="num muted">{pad(s + 1)}</span> {titles[s]}
          </h3>
          {s < quizStep ? (
            <StepCode.Provider value={{ key: `${lesson.id}/${s}`, code: lesson.python[s] ?? '' }}>
              <Body key={lesson.id} step={s} />
            </StepCode.Provider>
          ) : (
            <Quiz
              key={lesson.id}
              lesson={lesson}
              {...(nextLesson
                ? { next: { href: hrefOf({ screen: 'lesson', lessonId: nextLesson.id, step: 0 }), title: nextLesson.title } }
                : {})}
            />
          )}
        </div>

        <nav className="in-lesson" aria-label="Nesta aula">
          <span className="eyebrow">Nesta aula</span>
          <ol className="stepper">
            {titles.map((t, i) => {
              const state = i === s ? 'current' : seen.includes(i) || (i === quizStep && progress[lesson.id]?.done) ? 'seen' : '';
              return (
                <li key={t} className={state}>
                  <a href={href(i)} aria-current={i === s ? 'step' : undefined}>
                    <span className="step-dot num">{i === quizStep ? '✓' : i + 1}</span>
                    <span className="step-name">{t}</span>
                  </a>
                </li>
              );
            })}
          </ol>
          <div className="step-nav">
            {s > 0 ? (
              <a className="button" href={href(s - 1)}>
                ← Anterior
              </a>
            ) : (
              <span />
            )}
            {s < quizStep ? (
              <a className="button primary" href={href(s + 1)}>
                {s + 1 === quizStep ? 'Checagem →' : 'Próximo →'}
              </a>
            ) : null}
          </div>
        </nav>
      </article>
      {tutorOpen ? (
        <TutorPanel
          key={lesson.id}
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          moduleTitle={mod?.title ?? ''}
          step={s}
          stepTitle={titles[s] ?? ''}
          codeKey={s < quizStep ? `${lesson.id}/${s}` : `${lesson.id}/desafio`}
          initialCode={s < quizStep ? (lesson.python[s] ?? '') : lesson.challenge.starter}
          onClose={closeTutor}
        />
      ) : null}
    </div>
  );
}
