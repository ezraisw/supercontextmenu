# Super Context Menu

Context menus for web pages, with submenus, search, icons and keyboard control. It is plain JavaScript with TypeScript types and needs no other library.

<img src="demo/menu.png" width="446" alt="A context menu with icons, a disabled item and two open submenus">

Version 2 is a rewrite without jQuery. `superCm` from version 1 still works, but [a few things are different](#if-you-already-use-supercm).

## Getting started

Copy `supercontextmenu.js`, `engine.js` and `style.css` from the [dist](dist) folder into one folder of your project. The first file loads the second, so they have to stay together.

```html
<link rel="stylesheet" href="supercontextmenu/style.css">

<div id="files">Right-click here</div>

<script type="module">
  import { ContextMenu } from './supercontextmenu/supercontextmenu.js';

  const menu = new ContextMenu({
    items: [
      { label: 'Upload', icon: 'fa fa-upload', action: () => alert('Uploading') },
      { separator: true },
      { label: 'Share', items: [
        { label: 'By email', action: () => alert('Sending an email') },
        { label: 'As a link', action: () => alert('Copying the link') },
      ] },
    ],
  });

  document.getElementById('files').addEventListener('contextmenu', (event) => {
    event.preventDefault(); // keeps the browser's own menu away
    menu.open(event);
  });
</script>
```

To see it at work, run the [demo](#development).

## ContextMenu

### Options

| Option | Default | Meaning |
| --- | --- | --- |
| `items` | `[]` | The items of the menu |
| `search` | `false` | `true` shows a search box. `{ placeholder: 'Find...' }` also sets its placeholder |
| `autoClose` | `true` | Closes the menu when an item with an action is clicked |
| `renderIcon(element, icon)` | | Draws the icons of the items. See [Icons](#icons) |
| `onOpen()` | | Runs when the menu has opened |
| `onClose()` | | Runs when the menu has closed, whatever the reason. If an item was clicked, this runs before its action |
| `container` | `null` | An element to put the menu into, or a function that returns one. See [Dialogs](#dialogs) |

`onOpen`, `onClose` and `renderIcon` can do anything with the menu, such as changing or closing it.

### Items

| Property | Meaning |
| --- | --- |
| `id` | A name for editing the item later. It must be a string, and unique in the menu, including its submenus |
| `label` | The text of the item |
| `html` | `true` treats `label` as HTML. Never use it with text from other people, because HTML can run scripts |
| `icon` | CSS classes of an icon, such as `fa fa-plus` from Font Awesome. With `renderIcon`, it can be [anything else](#icons) |
| `action(item, menu)` | Runs when the item is clicked, or chosen with Enter |
| `items` | The items of a submenu |
| `disabled` | `true` shows the item faded. It can't be used |
| `data` | Anything you want to keep with the item. The menu doesn't use it |
| `separator` | `true` draws a line and ignores the other properties, except for `id` |

`action` can read `data` from the item that was chosen.

```js
const menu = new ContextMenu({
  items: [
    { label: 'Open profile', data: { userId: 'U1234' }, action: (item) => alert(item.data.userId) },
  ],
});
```

TypeScript finds out the type of `data` from the items you pass to `new ContextMenu`, including those in submenus. Not every item has to have `data`, so read it with `?.`.

Name the type yourself if those items don't show it, as in `new ContextMenu<User>(...)`. This is the case when

- the menu starts without items, or without `data` in them
- the items come from `map`, and their `action` reads `item.data`
- the menu has different kinds of `data`, as in `new ContextMenu<User | Product>(...)`

```ts
interface User { id: number; name: string }

function openFor(user: User, event: MouseEvent) {
  const menu = new ContextMenu<User>({
    items: [
      { label: user.name, items: [
        { label: 'Open profile', data: user, action: (item) => alert(item.data?.id) },
      ] },
      { separator: true },
      { label: 'Help' },
    ],
  });
  menu.open(event);
}
```

Elsewhere in your code, `MenuItem<User>` is the type of an item. It is either a `MenuOption<User>` or a `MenuSeparator`. `ContextMenuOptions<User>` is the type of what you pass to `new ContextMenu`. Code that doesn't read `data` can leave out `<User>`, because a plain `ContextMenu` or `MenuItem` stands for any kind.

If your menu has [icons of another kind](#icons), their type comes second, as in `MenuItem<User, Icon>`. If you name one of the two types in `new ContextMenu`, name both, as in `new ContextMenu<User, Icon>(...)`.

The types need TypeScript 5.4 or later.

### Icons

Without `renderIcon`, the `icon` of an item is CSS classes. With it, `icon` can be anything, because you draw it yourself. It can be an SVG file, for example, or a function that creates an element.

```js
import { createElement, Share2, Upload } from 'lucide';

const menu = new ContextMenu({
  items: [
    { label: 'Upload', icon: Upload },
    { label: 'Share', icon: Share2 },
  ],
  renderIcon: (element, icon) => {
    element.append(createElement(icon));
  },
});
```

`element` has room for 20 by 20 pixels. `renderIcon` runs when the item appears, and again when its `icon` is another value, compared with `===`. It gets a new empty element every time.

If something has to be cleaned up, return a function that does it. It runs before the icon is drawn again. It also runs when the item is gone, for example because the menu closed. With such a function, `renderIcon` gets the same element again the next time, with whatever you left in it.

```js
renderIcon: (element, name) => {
  const animation = startAnimation(element, name);
  return () => animation.stop();
},
```

### Dialogs

The menu also works inside modal dialogs, popovers and fullscreen elements of the browser. If you pass the event to `open`, it finds them by itself. Escape then closes the menu first, and the dialog the next time.

If a dialog is made of other elements, name the one that the menu should be in.

```js
const menu = new ContextMenu({
  container: () => document.querySelector('.my-dialog'),
  items: [{ label: 'Rename' }],
});
```

Some things are different there.

- The CSS of the dialog also affects the menu.
- A click on an item is also a click inside the dialog. If the dialog closes at clicks outside of its box, a click on an item beside it closes it too.
- Browsers before Chrome 114, Safari 17 and Firefox 125 can't do this. There, the menu stays behind a modal dialog.

### Methods

| Name | Meaning |
| --- | --- |
| `open(event)` | Opens the menu at `event.pageX` and `event.pageY`. Any object with these two numbers works. Add `target` if it can be inside a [dialog](#dialogs) |
| `close()` | Closes the menu and its submenus |
| `isOpen` | `true` while the menu is open |
| `items` | The current items, for reading only |
| `setItems(items)` | Replaces all items |
| `setOptions(options)` | Changes some of the [options](#options), including `items`. Options that you don't name stay as they are, and `undefined` brings back the default. A new `search` or `container` counts when the menu opens the next time. A new `renderIcon` only draws icons that come later |
| `update(target, changes)` | Changes some properties of one item. `data` and `items` are replaced as a whole |
| `add(items, place)` | Adds one item or an array of them. `place` is `{ before: target }` or `{ into: target }`. Without it, they go to the end |
| `remove(target)` | Removes one item |
| `destroy()` | Closes the menu and removes everything it added to the page |

A `target` is the `id` of an item, or the `item` that `action` received.

```js
const menu = new ContextMenu({
  items: [
    { id: 'favorite', label: 'Add to favorites' },
    { id: 'share', label: 'Share' },
  ],
});

menu.update('favorite', { label: 'Remove from favorites' });
menu.add({ id: 'mail', label: 'By email' }, { into: 'share' });
menu.add({ label: 'Rename' }, { before: 'share' });
menu.remove('mail');
```

### Good to know

- For a menu that depends on what was clicked, call `setItems` before `open`.
- Edits show at once, without losing the highlight, the open submenu, the scroll position or the search text. They also work while the menu is closed.
- The menu copies the items you give it, so your own arrays and objects never change. To change an item later, use `update`.
- `update` can't change an `id`. Setting a property to `undefined` removes it.
- An unknown `id` throws an error, and so does one that is used twice. Nothing changes then.
- Only one menu is open at a time. Opening one closes the other.
- The menu closes when the user presses Escape or Tab, clicks somewhere else, scrolls the page, or resizes the window. It also closes when your page hides or removes what the menu is in.

### Keyboard and screen readers

| Key | What it does |
| --- | --- |
| Up, Down | Goes to the previous or next item |
| Right, Left | Opens a submenu, or goes back |
| Enter | Chooses the item |
| Escape | Closes the menu |
| Tab | Closes the menu and goes on in the page |

An open menu has the keyboard focus. When it closes, the focus goes back to where it was, unless the user pressed something else.

The menu has ARIA roles and states for screen readers. The roles are `menu`, `menuitem` and `separator`. The states tell which item is highlighted, which ones are disabled, and whether a submenu is open. Icons are hidden from screen readers, so an item always needs a label.

## Styling

Set these variables anywhere in your own CSS, for example on `:root`.

| Variable | Default |
| --- | --- |
| `--scm-text` | `#616161` |
| `--scm-highlight` | `#4393E6` |
| `--scm-background` | `#FFFFFF` |
| `--scm-highlight-background` | `rgba(67, 147, 230, .1)` |
| `--scm-border` | `#EEEEEE` |
| `--scm-font-size` | `11pt` |
| `--scm-min-width` | `auto` |
| `--scm-max-height` | `none`, but the menu always stays in the window and scrolls if it has to |
| `--scm-z-index` | `50` |

```css
:root {
  --scm-background: #222;
  --scm-text: #ddd;
  --scm-border: #444;
}
```

For everything else, use the classes in [style.css](src/style.css). They all start with `scm-`.

## If you already use `superCm`

`superCm` no longer needs jQuery. Its functions and settings are still the same. Replace `context-menu.min.js` and `context-menu.min.css` with the files from the [dist](dist) folder. If you made your own version of the old stylesheet, replace only the script. Your version still works, because the old class names are still there.

```html
<link rel="stylesheet" href="context-menu.min.css">
<script src="context-menu.min.js"></script>
```

In a module, create the object yourself. `compat.js` also needs `engine.js` next to it.

```js
import { createSuperCm } from './supercontextmenu/compat.js';

const superCm = createSuperCm();
```

### What is different

Many bugs are gone, among them a page that froze, menus in the wrong place and errors in the console. These changes can affect your page.

- Labels are plain text now, so a label can no longer run scripts. HTML tags and codes such as `&amp;` show up literally. If your labels contain HTML that never comes from other people, `superCm.settings.htmlLabels = true` brings it back.
- DOM elements and jQuery objects no longer work as labels.
- Typing in the search box now highlights the first result. Enter runs it, and Down goes to the second one. Before, Enter did nothing, and Down went to the first result.
- A submenu moves along or closes when its option changes.
- A tall menu that opens under the mouse highlights nothing until the mouse moves.
- Your event listeners on `body` no longer get `mousedown` and `contextmenu` events from inside the menu. The same goes for listeners on `document` that you added without jQuery, and for jQuery handlers made for the menu's elements, such as `$(document).on('mousedown', '.context-menu-option', ...)`.
- jQuery's `.trigger()` on the menu's own elements has no effect anymore, except for `click`.
- jQuery's `.trigger()` on `window` or `document`, such as `$(window).trigger('resize')`, no longer closes the menu. Real resizing and scrolling still do.
- Right-clicking inside the menu no longer shows the browser's own menu, except in the search box.
- The menu has ARIA roles now, so screen readers can recognize its items, disabled options and submenus. They aren't told which option is highlighted, because `superCm` doesn't take the keyboard focus. `ContextMenu` does.
- Internet Explorer 11 is not supported anymore.

### Creating a menu

```js
document.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  superCm.createMenu([
    {
      icon: 'fa fa-plus',
      label: 'Add a new item',
      action(option, contextMenuIndex, optionIndex) {
        alert('You chose option number ' + optionIndex);
      },
    },
    { separator: true },
    { label: 'More', submenu: [{ label: 'Inside' }] },
    { label: 'Not now', disabled: true },
  ], event);
});
```

`createMenu` also takes jQuery events. `action` gets three arguments.

- `option` is your own option object. So is `this`.
- `contextMenuIndex` is 0 for the first menu, 1 for its submenu, and so on.
- `optionIndex` is the position in that menu. After a search, it is the position in the results, so use `option` to find out what was chosen.

### Settings

Change the properties of `superCm.settings` one by one.

| Setting | Default | Meaning |
| --- | --- | --- |
| `minWidth`, `maxHeight` | `null` | A number of pixels, or a CSS length such as `'20em'` |
| `autoClose` | `false` | Closes the menu when an option with an action is clicked |
| `searchBar` | `false` | Shows a search box in the next menu |
| `searchBarPlaceholder` | `'Search...'` | The placeholder of the search box |
| `zIndex` | `50` | The z-index of the first menu. Each submenu has one more |
| `htmlLabels` | `false` | Treats all labels as HTML |

### Functions

`level` is 0 for the first menu, 1 for its submenu, and so on. Changes to options show after `updateMenu()`. Functions with a `level` throw an error if that level isn't open.

| Function | What it does |
| --- | --- |
| `createMenu(options, event)` | Opens a menu |
| `destroyMenu()` | Closes it |
| `isOpen()` | Whether a menu is open |
| `updateMenu(moveX = true, moveY = true)` | Shows the changes in all levels. `false` stops them from moving in that direction |
| `updateMenuIndex(level, moveX = true, moveY = true)` | The same for one level |
| `getMenuOptions(level)` | Returns the options of a level |
| `setMenuOptions(level, options)` | Replaces all options of a level |
| `setMenuOption(level, position, option)` | Replaces one option |
| `addMenuOption(level, option, position)` | Adds an option, at the end if there is no position |
| `addMenuOptions(level, options, position)` | Adds several options |
| `deleteMenuOption(level, position)` | Removes an option |

## Development

```bash
npm ci
npx playwright install --with-deps
npm test
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Opens the demo. It uses the files in `dist`, so run `npm run build` after a change |
| `npm test` | Builds `dist` and runs all tests in Chromium, Firefox and WebKit |
| `npm run build` | Builds `dist`, which is part of the repository |
| `npm run check` | Checks the types |

The tests in `tests/shared` and `tests/compat` also run against the old jQuery version in `tests/legacy`, to make sure that `superCm` still behaves the same.

## License

[MIT](LICENSE)
