import type { Engine } from './engine';
import { usable } from './match';

/** Handles the keys of an open menu, wherever the focus is. */
export function listenToKeys(engine: Engine, options: AddEventListenerOptions): void {
  document.addEventListener(
    'keydown',
    (event) => {
      // In Japanese or Chinese, for example, Enter also confirms the word that is being typed. Safari sends that key
      // after the composition has ended, and then only the old key code tells.
      if (event.isComposing || event.keyCode === 229) return;
      // No menu is open, or the page removed it without closing it.
      if (!engine.isOpen) return engine.close();

      const { active } = engine;
      const row = active ? engine.levels[active.level]!.rows[active.position] : undefined;
      switch (event.key) {
        case 'ArrowUp':
        case 'ArrowDown':
          event.preventDefault();
          moveHighlight(engine, event.key === 'ArrowDown' ? 1 : -1);
          break;
        case 'ArrowRight':
          if (!active || !row?.submenu) break;
          event.preventDefault();
          if (engine.openSubmenu(active.level, active.position)) engine.focusLevel(active.level + 1);
          break;
        case 'ArrowLeft': {
          if (!active || active.level === 0) break;
          event.preventDefault();
          const parent = active.level - 1;
          const position = engine.levels[parent]!.openPosition;
          engine.closeFrom(active.level);
          // Closing moves the focus, and the page can answer that by closing the whole menu.
          if (!engine.isOpen) break;
          engine.highlight(parent, position, 'keyboard');
          engine.focusLevel(parent);
          break;
        }
        case 'Enter':
          event.preventDefault();
          // A real click, so that the page sees it like one with the mouse.
          if (active && row) (engine.levels[active.level]!.list.children[active.position] as HTMLElement).click();
          break;
        case 'Escape':
          engine.close();
          break;
        case 'Tab':
          // The focus goes back first, and then the browser moves it on from there.
          if (engine.ownsFocus) engine.close();
          break;
      }
    },
    options,
  );
}

/** Highlights the next usable row, and starts over at the other end. Nothing happens if there is none. */
function moveHighlight(engine: Engine, step: 1 | -1): void {
  const highlighted = engine.active && engine.active.position !== -1 ? engine.active : null;
  const level = highlighted ? highlighted.level : engine.levels.length - 1;
  const { rows } = engine.levels[level]!;
  let position = highlighted ? highlighted.position : step === 1 ? -1 : rows.length;
  for (let tries = 0; tries < rows.length; tries++) {
    position = (position + step + rows.length) % rows.length;
    if (!usable(rows[position])) continue;
    engine.highlight(level, position, 'keyboard');
    engine.scrollToRow(level, position);
    engine.focusLevel(level);
    return;
  }
}
