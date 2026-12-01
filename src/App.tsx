import { useEffect } from 'react';
import { AccountMenu } from './account/AccountMenu';
import { initAccount, useAccount } from './account/client';
import { Concepts } from './Concepts';
import { LESSONS } from './lessons/course';
import { LessonView } from './LessonView';
import { Privacy } from './Privacy';
import { hrefOf, type Route } from './routes';
import { ThemeToggle } from './theme/ThemeToggle';
import { useRoute } from './useRoute';
import { useProgress } from './progress';

function Home() {
  const progress = useProgress();
  const first = LESSONS.find((l) => !progress[l.id]?.done) ?? LESSONS[0];
  const started = LESSONS.some((l) => progress[l.id]?.seen.length);
  return (
    <section className="home" aria-labelledby="home-title">
      <h2 id="home-title">Aprenda machine learning mexendo nos modelos</h2>
      <p>
        Aulas curtas, com o conceito explicado em poucas linhas e um laboratório ao lado para você
        ajustar os números e ver o modelo reagir.
      </p>
      <nav aria-label="Começar">
        {first ? (
          <a className="button primary" href={hrefOf({ screen: 'lesson', lessonId: first.id, step: 0 })}>
            {started ? `Continuar: ${first.title}` : 'Começar a primeira aula'}
          </a>
        ) : null}
      </nav>
      <ol className="home-lessons">
        {LESSONS.map((l, i) => (
          <li key={l.id}>
            <a href={hrefOf({ screen: 'lesson', lessonId: l.id, step: 0 })} className="problem-card">
              <span className="num muted">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <span className="problem-title">{l.title}</span>
                <span className="problem-status">{l.summary}</span>
              </span>
              <span className="num muted">{progress[l.id]?.done ? 'concluída' : `${l.minutes} min`}</span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Screen({ route }: { route: Route }) {
  switch (route.screen) {
    case 'home':
      return <Home />;
    case 'lesson':
      return <LessonView lessonId={route.lessonId} step={route.step} />;
    case 'concepts':
      return <Concepts />;
    case 'privacy':
      return <Privacy />;
    default:
      return (
        <section className="home">
          <h2>Tela não encontrada</h2>
          <a className="button" href={hrefOf({ screen: 'home' })}>
            Voltar ao início
          </a>
        </section>
      );
  }
}

export function App() {
  const route = useRoute();
  const first = LESSONS[0];
  const account = useAccount();
  useEffect(() => {
    void initAccount();
  }, []);
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>
          <a href={hrefOf({ screen: 'home' })}>MLLAB</a>
        </h1>
        <nav className="top-nav" aria-label="Seções">
          {first ? (
            <a
              href={hrefOf({ screen: 'lesson', lessonId: first.id, step: 0 })}
              aria-current={route.screen === 'lesson' ? 'page' : undefined}
            >
              Aulas
            </a>
          ) : null}
        </nav>
        <AccountMenu />
        <ThemeToggle />
      </header>
      <main>
        <Screen route={route} />
      </main>
      {/* O aviso fala do login: some onde o site não tem login (build estático). */}
      {account.kind === 'off' ? null : (
        <footer className="app-footer">
          <a href={hrefOf({ screen: 'privacy' })}>Privacidade</a>
        </footer>
      )}
    </div>
  );
}
