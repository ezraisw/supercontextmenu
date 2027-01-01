import type { Classes, Row } from './types';

/** The one row of a level that has nothing to show. */
const EMPTY: Row = {
  key: Symbol('empty'),
  certain: true,
  source: null,
  separator: false,
  disabled: true,
  submenu: false,
  label: '< Empty >',
  html: false,
  icon: '',
  text: '',
};

function create<Name extends keyof HTMLElementTagNameMap>(name: Name, classes: string): HTMLElementTagNameMap[Name] {
  const element = document.createElement(name);
  element.className = classes;
  return element;
}

/** Creates the elements of a level without rows. They stay the same until the level closes. */
export function createLevel(classes: Classes, search: { placeholder: string } | null) {
  const element = create('div', classes.menu);
  let input: HTMLInputElement | null = null;
  if (search) {
    input = document.createElement('input');
    input.type = 'text';
    input.placeholder = search.placeholder;
    input.setAttribute('aria-label', search.placeholder);
    const box = create('div', classes.search);
    box.append(input);
    element.append(box);
  }

  // The list has the role, and not the whole menu, because a search box may not be inside a menu.
  const list = create('div', classes.list);
  list.setAttribute('role', 'menu');
  element.append(list);
  return { element, input, list };
}

/** Shows the rows in the list and returns what it drew, which is never nothing. Row elements are used again. */
export function drawRows(list: HTMLElement, rows: Row[], classes: Classes): Row[] {
  const shown = rows.length ? rows : [EMPTY];
  shown.forEach((row, position) => {
    const element = list.children[position] ?? list.appendChild(document.createElement('div'));
    drawRow(element, row, classes);
  });
  while (list.children.length > shown.length) list.lastElementChild!.remove();
  return shown;
}

function drawRow(element: Element, row: Row, classes: Classes): void {
  const opens = row.submenu && !row.disabled && !row.separator;
  element.replaceChildren();
  element.className = row.separator
    ? classes.separator
    : row.disabled
      ? classes.disabled
      : opens
        ? classes.parent
        : classes.item;

  element.setAttribute('role', row.separator ? 'separator' : 'menuitem');
  setAttribute(element, 'aria-disabled', row.disabled && !row.separator ? 'true' : null);
  setAttribute(element, 'aria-haspopup', opens ? 'menu' : null);
  setAttribute(element, 'aria-expanded', opens ? 'false' : null);

  if (row.separator) {
    element.append(create('hr', classes.line));
    return;
  }
  if (row.icon) {
    const icon = create('i', `${classes.icon} ${row.icon}`);
    icon.setAttribute('aria-hidden', 'true');
    element.append(icon);
  }
  if (row.label) {
    const text = create('span', classes.text);
    if (row.html) text.innerHTML = row.label;
    else text.textContent = row.label;
    element.append(text);
  }
}

/** Shows which row is highlighted and which one has its submenu open. Position -1 means none. */
export function markRows(list: HTMLElement, highlighted: number, open: number, classes: Classes): void {
  Array.from(list.children).forEach((element, position) => {
    for (const name of classes.active.split(' ')) element.classList.toggle(name, position === highlighted);
    for (const name of classes.open.split(' ')) element.classList.toggle(name, position === open);
    if (element.hasAttribute('aria-expanded')) element.setAttribute('aria-expanded', String(position === open));
  });
}

function setAttribute(element: Element, name: string, value: string | null): void {
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}
