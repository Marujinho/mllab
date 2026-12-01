import { browserStorage } from './theme/theme';

/** A trilha do curso aberta ou escondida; vale para todas as aulas, por navegador. */
export type SidebarState = 'open' | 'closed';

const KEY = 'mllab:sidebar';

/** Só um 'closed' salvo esconde a trilha; qualquer outra coisa (ou storage indisponível) deixa aberta. */
export function readSidebar(
  storage: Pick<Storage, 'getItem'> | null = browserStorage(),
): SidebarState {
  try {
    return storage?.getItem(KEY) === 'closed' ? 'closed' : 'open';
  } catch {
    return 'open';
  }
}

export function storeSidebar(
  state: SidebarState,
  storage: Pick<Storage, 'setItem'> | null = browserStorage(),
): void {
  try {
    storage?.setItem(KEY, state);
  } catch {
    // Não salvou; a escolha vale só nesta visita.
  }
}
