import type { Engine } from './engine';

/** Handles the keys of an open menu, wherever the focus is. */
export function listenToKeys(engine: Engine, signal: AbortSignal): void {
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') engine.close();
    },
    { signal },
  );
}
