export type Route =
  | { screen: 'home' }
  | { screen: 'lesson'; lessonId: string; step: number }
  | { screen: 'concepts' }
  | { screen: 'privacy' }
  | { screen: 'not-found' };

/**
 * Hashes simples (#conceitos, #aula-<id>, #aula-<id>-<passo>), sem barras: assim a rota
 * funciona também quando o app é publicado num visualizador que só repassa #nome.
 * Os formatos antigos (#/aulas/<id>/<passo>) continuam aceitos.
 */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (path === '') return { screen: 'home' };
  if (path === 'conceitos') return { screen: 'concepts' };
  if (path === 'privacidade') return { screen: 'privacy' };
  const m =
    /^aula-([a-z][a-z0-9-]{0,63}?)(?:-(\d{1,2}))?$/.exec(path) ??
    /^aulas\/([a-z][a-z0-9-]{0,63})(?:\/(\d{1,2}))?$/.exec(path);
  if (m?.[1]) return { screen: 'lesson', lessonId: m[1], step: m[2] ? Number(m[2]) - 1 : 0 };
  return { screen: 'not-found' };
}

export function hrefOf(route: Route): string {
  switch (route.screen) {
    case 'home':
      return '#';
    case 'concepts':
      return '#conceitos';
    case 'privacy':
      return '#privacidade';
    case 'lesson':
      return route.step > 0 ? `#aula-${route.lessonId}-${route.step + 1}` : `#aula-${route.lessonId}`;
    case 'not-found':
      return '#';
  }
}
