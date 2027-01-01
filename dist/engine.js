// src/engine/draw.ts
/** The one row of a level that has nothing to show. */
var EMPTY = {
	key: Symbol("empty"),
	certain: true,
	source: null,
	separator: false,
	disabled: true,
	submenu: false,
	label: "< Empty >",
	html: false,
	icon: "",
	text: ""
};
function create(name, classes) {
	const element = document.createElement(name);
	element.className = classes;
	return element;
}
/** Creates the elements of a level without rows. They stay the same until the level closes. */
function createLevel(classes, search) {
	const element = create("div", classes.menu);
	let input = null;
	if (search) {
		input = document.createElement("input");
		input.type = "text";
		input.placeholder = search.placeholder;
		input.setAttribute("aria-label", search.placeholder);
		const box = create("div", classes.search);
		box.append(input);
		element.append(box);
	}
	const list = create("div", classes.list);
	list.setAttribute("role", "menu");
	element.append(list);
	return {
		element,
		input,
		list
	};
}
/** Shows the rows in the list and returns what it drew, which is never nothing. Row elements are used again. */
function drawRows(list, rows, classes) {
	const shown = rows.length ? rows : [EMPTY];
	shown.forEach((row, position) => {
		drawRow(list.children[position] ?? list.appendChild(document.createElement("div")), row, classes);
	});
	while (list.children.length > shown.length) list.lastElementChild.remove();
	return shown;
}
function drawRow(element, row, classes) {
	const opens = row.submenu && !row.disabled && !row.separator;
	element.replaceChildren();
	element.className = row.separator ? classes.separator : row.disabled ? classes.disabled : opens ? classes.parent : classes.item;
	element.setAttribute("role", row.separator ? "separator" : "menuitem");
	setAttribute(element, "aria-disabled", row.disabled && !row.separator ? "true" : null);
	setAttribute(element, "aria-haspopup", opens ? "menu" : null);
	setAttribute(element, "aria-expanded", opens ? "false" : null);
	if (row.separator) {
		element.append(create("hr", classes.line));
		return;
	}
	if (row.icon) {
		const icon = create("i", `${classes.icon} ${row.icon}`);
		icon.setAttribute("aria-hidden", "true");
		element.append(icon);
	}
	if (row.label) {
		const text = create("span", classes.text);
		if (row.html) text.innerHTML = row.label;
		else text.textContent = row.label;
		element.append(text);
	}
}
/** Shows which row is highlighted and which one has its submenu open. Position -1 means none. */
function markRows(list, highlighted, open, classes) {
	Array.from(list.children).forEach((element, position) => {
		for (const name of classes.active.split(" ")) element.classList.toggle(name, position === highlighted);
		for (const name of classes.open.split(" ")) element.classList.toggle(name, position === open);
		if (element.hasAttribute("aria-expanded")) element.setAttribute("aria-expanded", String(position === open));
	});
}
function setAttribute(element, name, value) {
	if (value === null) element.removeAttribute(name);
	else element.setAttribute(name, value);
}
// src/engine/focus.ts
/** The element of a level that takes the focus. */
var focusElement = (level) => level.input ?? level.list;
/** Moves the focus into a level. The page must not scroll, because that would close the menu. */
function focusLevel(level) {
	focusElement(level).focus({ preventScroll: true });
}
/** Which level has the focus, or -1 if it is somewhere else on the page. */
function levelWithFocus(levels) {
	return levels.findIndex(({ element }) => element.contains(document.activeElement));
}
/** Prepares the elements of a level for the keyboard and for screen readers. `id` has to be unique on the page. */
function makeFocusable({ input, list }, id) {
	list.id = id;
	list.tabIndex = -1;
	input?.setAttribute("aria-controls", id);
}
/** Tells screen readers which row is highlighted, because the focus itself stays on the level. */
function nameHighlighted(level, position) {
	const row = level.list.children[position];
	if (row) {
		row.id = `${level.list.id}-${position}`;
		focusElement(level).setAttribute("aria-activedescendant", row.id);
	} else focusElement(level).removeAttribute("aria-activedescendant");
}
// src/engine/match.ts
/** Whether a row can be highlighted and clicked. */
function usable(row) {
	return !!row && !row.separator && !row.disabled;
}
/**
* Finds a row again after its level was edited, and returns its new position or -1.
*
* Pages may replace a row with a new object for the same thing. So if the key is gone, the row that took its
* position counts as the same one, unless that row was in the level before.
*/
function findRow(row, position, before, now) {
	if (now[position]?.key === row.key) return position;
	const moved = now.findIndex((candidate) => candidate.key === row.key);
	if (moved !== -1 || row.certain) return moved;
	const successor = now[position];
	return successor && !before.some((old) => old.key === successor.key) ? position : -1;
}
// src/engine/keyboard.ts
/** Handles the keys of an open menu, wherever the focus is. */
function listenToKeys(engine, options) {
	document.addEventListener("keydown", (event) => {
		if (event.isComposing || event.keyCode === 229) return;
		if (!engine.isOpen) return engine.close();
		const { active } = engine;
		const row = active ? engine.levels[active.level].rows[active.position] : void 0;
		switch (event.key) {
			case "ArrowUp":
			case "ArrowDown":
				event.preventDefault();
				moveHighlight(engine, event.key === "ArrowDown" ? 1 : -1);
				break;
			case "ArrowRight":
				if (!active || !row?.submenu) break;
				event.preventDefault();
				if (engine.openSubmenu(active.level, active.position)) engine.focusLevel(active.level + 1);
				break;
			case "ArrowLeft": {
				if (!active || active.level === 0) break;
				event.preventDefault();
				const parent = active.level - 1;
				const position = engine.levels[parent].openPosition;
				engine.closeFrom(active.level);
				if (!engine.isOpen) break;
				engine.highlight(parent, position, "keyboard");
				engine.focusLevel(parent);
				break;
			}
			case "Enter":
				event.preventDefault();
				if (active && row) engine.levels[active.level].list.children[active.position].click();
				break;
			case "Escape":
				engine.close();
				break;
			case "Tab": if (engine.ownsFocus) engine.close();
		}
	}, options);
}
/** Highlights the next usable row, and starts over at the other end. Nothing happens if there is none. */
function moveHighlight(engine, step) {
	const highlighted = engine.active && engine.active.position !== -1 ? engine.active : null;
	const level = highlighted ? highlighted.level : engine.levels.length - 1;
	const { rows } = engine.levels[level];
	let position = highlighted ? highlighted.position : step === 1 ? -1 : rows.length;
	for (let tries = 0; tries < rows.length; tries++) {
		position = (position + step + rows.length) % rows.length;
		if (!usable(rows[position])) continue;
		engine.highlight(level, position, "keyboard");
		engine.scrollToRow(level, position);
		engine.focusLevel(level);
		return;
	}
}
// src/engine/mouse.ts
var same = (a, b) => a?.level === b?.level && a?.position === b?.position;
/**
* Follows the mouse while a menu is open.
*
* Browsers also send mouse events when the page changes under a resting mouse. Their coordinates are the same
* as before, and that is how they are told apart from real movements.
*/
function listenToMouse(engine, signal) {
	let pointer = {
		x: engine.start.x - scrollX,
		y: engine.start.y - scrollY
	};
	let hasMoved = false;
	/** The row that the mouse entered. It is null if another row came there without the mouse moving. */
	let entered = null;
	const isAtPointer = (event) => event.clientX === pointer?.x && event.clientY === pointer.y;
	const underMouse = () => pointer ? document.elementFromPoint(pointer.x, pointer.y) : null;
	const rowUnderMouse = () => engine.locate(underMouse());
	function contentMoved() {
		if (entered && !same(entered, rowUnderMouse())) entered = null;
	}
	function rowsChanged(level, find) {
		if (entered?.level !== level) return;
		const position = find(entered.position);
		entered = position === -1 ? null : {
			level,
			position
		};
	}
	function moveTo(event) {
		pointer = {
			x: event.clientX,
			y: event.clientY
		};
		hasMoved = true;
		pointAt(engine.locate(event.target));
	}
	function pointAt(place) {
		if (place && same(place, entered)) return;
		const { active } = engine;
		if (active && active.position !== -1 && (active.by === "mouse" || same(active, entered))) engine.clearHighlight();
		entered = place;
		if (!place) return;
		const row = engine.levels[place.level].rows[place.position];
		if (!usable(row)) return;
		engine.highlight(place.level, place.position, "mouse");
		if (row.submenu) engine.openSubmenu(place.level, place.position);
		else engine.closeFrom(place.level + 1);
	}
	function listScrolled(level) {
		const index = engine.levels.indexOf(level);
		if (index === -1 || level.list.scrollTop === level.scrollTop) return;
		level.scrollTop = level.list.scrollTop;
		engine.closeFrom(index + 1);
		const target = underMouse();
		if (target && level.list.contains(target)) {
			const place = engine.locate(target);
			if (place && usable(level.rows[place.position])) engine.highlight(place.level, place.position, "mouse");
			else engine.clearHighlight();
		}
		contentMoved();
	}
	const options = {
		capture: true,
		signal
	};
	document.addEventListener("mousemove", (event) => {
		if (!isAtPointer(event)) moveTo(event);
	}, options);
	document.addEventListener("mouseover", (event) => {
		if (hasMoved && !isAtPointer(event)) moveTo(event);
	}, options);
	document.addEventListener("wheel", (event) => {
		pointer = {
			x: event.clientX,
			y: event.clientY
		};
		hasMoved = true;
	}, {
		...options,
		passive: true
	});
	document.documentElement.addEventListener("mouseleave", () => {
		pointer = null;
		pointAt(null);
	}, { signal });
	return {
		contentMoved,
		rowUnderMouse,
		rowsChanged,
		listScrolled
	};
}
// src/engine/place.ts
/**
* The width or height of an element with padding and border.
*
* It is read from the computed style, as jQuery does it. `getBoundingClientRect()` differs in the last digits,
* which is enough to draw some letters differently than the jQuery version did.
*/
function outerSize(element, name) {
	const style = getComputedStyle(element);
	const size = parseFloat(style[name]) || 0;
	if (style.boxSizing === "border-box") return size;
	return (name === "width" ? [
		style.paddingLeft,
		style.paddingRight,
		style.borderLeftWidth,
		style.borderRightWidth
	] : [
		style.paddingTop,
		style.paddingBottom,
		style.borderTopWidth,
		style.borderBottomWidth
	]).reduce((sum, value) => sum + (parseFloat(value) || 0), size);
}
/**
* Where `left: 0` and `top: 0` are, seen from the corner of the page. It isn't the corner itself if the body is
* positioned. A plain element measures it, because the menu can have a margin or an animation from the page's CSS.
*/
function findOrigin() {
	const probe = document.createElement("div");
	probe.style.cssText = "all:initial!important;position:absolute!important;left:0!important;top:0!important";
	document.body.append(probe);
	const { left, top } = probe.getBoundingClientRect();
	probe.remove();
	return {
		x: left + window.scrollX,
		y: top + window.scrollY
	};
}
/** Sizes a level and puts it where it belongs. The steps depend on each other, so their order matters. */
function place(engine, host, index, moves) {
	const level = engine.levels[index];
	const { element, list } = level;
	const { style } = element;
	const { clientWidth, clientHeight } = document.scrollingElement ?? document.documentElement;
	const view = {
		left: window.scrollX,
		top: window.scrollY,
		width: clientWidth,
		height: clientHeight
	};
	const scrollTop = list.scrollTop;
	const size = host.size(index);
	style.minWidth = size.minWidth ?? "";
	style.zIndex = size.zIndex ?? "";
	style.maxHeight = size.maxHeight ?? "";
	const limit = getComputedStyle(element).maxHeight;
	style.left = "0px";
	style.top = "0px";
	const origin = findOrigin();
	const width = outerSize(element, "width");
	const height = outerSize(element, "height");
	const fitsX = (x) => x - view.left + width < view.width;
	const fitsY = (y) => y - view.top + height < view.height;
	let start = engine.start;
	const flip = {
		x: width,
		y: height
	};
	if (index > 0) {
		const parent = engine.levels[index - 1];
		const row = parent.list.children[parent.openPosition];
		const parentWidth = outerSize(parent.element, "width");
		start = {
			x: parent.x + parentWidth,
			y: parent.y + row.offsetTop - parent.list.scrollTop - parseInt(getComputedStyle(parent.list).paddingTop)
		};
		const { paddingTop, paddingBottom } = getComputedStyle(list);
		flip.x += parentWidth;
		flip.y -= parseInt(paddingTop) + parseInt(paddingBottom) + outerSize(list.lastElementChild, "height");
	}
	const stays = index === 0 && level.placed;
	if ((moves.x || !level.placed) && !(stays && fitsX(level.x))) level.x = fitsX(start.x) ? start.x : Math.max(start.x - flip.x, view.left);
	if ((moves.y || !level.placed) && !(stays && fitsY(level.y))) level.y = fitsY(start.y) ? start.y : Math.max(start.y - flip.y, view.top);
	level.placed = true;
	style.left = `${level.x - origin.x}px`;
	style.top = `${level.y - origin.y}px`;
	const room = `${view.height - (level.y - view.top)}px`;
	style.maxHeight = limit === "none" ? room : `min(${limit}, ${room})`;
	list.scrollTop = scrollTop;
	if (list.scrollTop !== scrollTop) level.scrollTop = list.scrollTop;
}
// src/engine/search.ts
/** What a label looks like on the screen. Parsing HTML this way doesn't run its scripts. */
function visibleText(label, html) {
	return html ? new DOMParser().parseFromString(label, "text/html").body.textContent ?? "" : label;
}
/**
* Finds the rows whose text contains the keyword, which has to be in lower case. If a row isn't found itself,
* the results of its submenu take its place.
*/
function searchRows(rows, keyword, submenu) {
	return rows.flatMap((row) => row.text.toLowerCase().includes(keyword) ? [row] : searchRows(submenu(row), keyword, submenu));
}
// src/engine/engine.ts
/** Only one menu is open at a time. */
var current = null;
/** The open levels of one menu, and everything that happens to them. */
var Engine = class {
	levels = [];
	/** Where the first menu was opened, on the page. */
	start = {
		x: 0,
		y: 0
	};
	active = null;
	#host;
	#listeners = new AbortController();
	/** Whether the handlers of the page on document run after those of the menu. See `listenFromNowOn`. */
	#listensAlways = false;
	#mouse = null;
	/** What had the focus before the menu opened. */
	#focusedBefore = null;
	/** The start of all ids. It is random, because a page can contain two copies of this code. */
	#id = `scm-${Math.random().toString(36).slice(2, 10)}`;
	constructor(host) {
		this.#host = host;
	}
	/** Whether the menu takes the keyboard focus while it is open. */
	get ownsFocus() {
		return this.#host.ownsFocus;
	}
	/** Whether a menu is on the page. It is not if the page removed it. */
	get isOpen() {
		return !!this.levels[0]?.element.isConnected;
	}
	open(x, y) {
		current?.close();
		current = this;
		this.start = {
			x,
			y
		};
		this.#focusedBefore = document.activeElement;
		this.#listeners = new AbortController();
		const { signal } = this.#listeners;
		if (!this.#listensAlways) {
			this.#listen({ signal });
			listenToKeys(this, {
				signal,
				capture: true
			});
		}
		this.#mouse = listenToMouse(this, signal);
		this.#openLevel(null);
		this.focusLevel(0);
	}
	/**
	* Listens to the page all the time, and not only while a menu is open. Handlers that the page adds later then run
	* after those of the menu, so they find the menu closed and its keys used, as in the jQuery version.
	*/
	listenFromNowOn() {
		this.#listensAlways = true;
		this.#listen({});
		listenToKeys(this, {});
	}
	/** Closes the menu when something happens outside. */
	#listen(options) {
		document.addEventListener("mousedown", () => this.close(false), options);
		window.addEventListener("scroll", () => this.close(), options);
		window.addEventListener("resize", () => this.close(), options);
	}
	/** Closes the menu. The focus goes back to where it was, unless the page has moved it in the meantime. */
	close(returnFocus = true) {
		if (!this.levels.length) return;
		const hasFocus = this.#host.ownsFocus && levelWithFocus(this.levels) !== -1;
		this.#listeners.abort();
		this.closeFrom(0);
		current = null;
		if (hasFocus && returnFocus) this.#focusedBefore?.focus?.({ preventScroll: true });
	}
	/** Closes this level and all deeper ones. */
	closeFrom(level) {
		if (this.levels.length <= level) return;
		if (level > 0 && levelWithFocus(this.levels) >= level) {
			this.focusLevel(level - 1);
			if (this.levels.length <= level) return;
		}
		while (this.levels.length > level) {
			this.levels.pop().element.remove();
			this.#host.levelClosed?.(this.levels.length);
		}
		if (this.active && this.active.level >= level) this.active = this.#host.ownsFocus && level > 0 ? {
			level: level - 1,
			position: -1,
			by: "keyboard"
		} : null;
		if (level === 0) return;
		this.levels[level - 1].openPosition = -1;
		this.#mark();
		this.#mouse.contentMoved();
	}
	/** Moves the keyboard focus into a level, if this menu takes the focus at all. */
	focusLevel(index) {
		const level = this.levels[index];
		if (this.#host.ownsFocus && level) focusLevel(level);
	}
	/** Opens the submenu of a row. Returns `false` if it is already open. */
	openSubmenu(level, position) {
		const parent = this.levels[level];
		if (parent.openPosition === position) return false;
		this.closeFrom(level + 1);
		if (!this.levels.includes(parent)) return false;
		parent.openPosition = position;
		this.#openLevel(parent.rows[position]);
		return true;
	}
	highlight(level, position, by) {
		this.active = {
			level,
			position,
			by
		};
		this.#mark();
	}
	clearHighlight() {
		this.active = null;
		if (this.#host.ownsFocus) {
			const focused = levelWithFocus(this.levels);
			this.active = {
				level: focused === -1 ? this.levels.length - 1 : focused,
				position: -1,
				by: "keyboard"
			};
		}
		this.#mark();
	}
	/** Scrolls the list of a level until the row is visible. Scrolling closes the submenu, as it does by mouse. */
	scrollToRow(index, position) {
		const level = this.levels[index];
		const row = level.list.children[position].getBoundingClientRect();
		const list = level.list.getBoundingClientRect();
		const before = level.list.scrollTop;
		if (row.top < list.top) level.list.scrollTop = Math.floor(before + row.top - list.top);
		else if (row.bottom > list.bottom) level.list.scrollTop = Math.ceil(before + row.bottom - list.bottom);
		if (level.list.scrollTop === before) return;
		level.scrollTop = level.list.scrollTop;
		this.closeFrom(index + 1);
		this.#mouse.contentMoved();
	}
	/** Does what a click on a row does. */
	run(level, position) {
		const row = this.levels[level].rows[position];
		const action = usable(row) && this.#host.action(row, level, position);
		if (!action) return;
		if (this.#host.autoClose()) this.close();
		else this.closeFrom(level + 1);
		action();
	}
	/**
	* Shows the current rows of one level, or of all of them. `x` and `y` say in which directions the levels may
	* move. Submenus and the highlight stay with their rows.
	*/
	redraw({ level, x = true, y = true } = {}) {
		if (!this.levels.length) return;
		const last = level ?? 1e400;
		for (let index = level ?? 0; index < this.levels.length; index++) {
			if (index <= last) this.#redrawLevel(index);
			if (!this.levels.length) return;
			place(this, this.#host, index, {
				x,
				y
			});
		}
		if (this.active?.by === "mouse" && this.active.position !== -1) {
			const under = this.#mouse.rowUnderMouse();
			if (under && usable(this.levels[under.level].rows[under.position])) this.highlight(under.level, under.position, "mouse");
			else this.clearHighlight();
		}
		this.#mark();
		this.#mouse.contentMoved();
	}
	#redrawLevel(index) {
		const level = this.levels[index];
		const above = this.levels[index - 1];
		const find = this.#draw(index, above ? above.rows[above.openPosition] : null, false);
		if (level.openPosition !== -1) {
			const position = find(level.openPosition);
			const row = level.rows[position];
			if (usable(row) && row.submenu) level.openPosition = position;
			else this.closeFrom(index + 1);
		}
		const { active } = this;
		if (active?.level === index && active.position !== -1 && active.by === "keyboard") {
			const position = find(active.position);
			if (usable(level.rows[position])) this.highlight(index, position, "keyboard");
			else this.clearHighlight();
		}
	}
	/** Where the row is that contains this element of the page, or `null` if none does. */
	locate(target) {
		for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
			const level = this.levels.findIndex(({ list }) => list === element.parentElement);
			if (level !== -1) return {
				level,
				position: Array.from(element.parentElement.children).indexOf(element)
			};
		}
		return null;
	}
	/** What the user is searching for, or an empty string. */
	get #keyword() {
		return this.levels[0]?.input?.value.trim().toLowerCase() ?? "";
	}
	/** Shows the results while the user types. */
	#search() {
		this.closeFrom(1);
		this.#draw(0, null, true);
		const first = this.#keyword ? this.levels[0].rows.findIndex(usable) : -1;
		if (first === -1) this.clearHighlight();
		else this.highlight(0, first, "keyboard");
		place(this, this.#host, 0, {
			x: true,
			y: false
		});
		if (first !== -1) this.scrollToRow(0, first);
		this.#mouse.contentMoved();
	}
	/**
	* Draws the current rows of a level. Returns a function that finds out where a row went.
	*
	* `sameObjects` says that the rows can't have been replaced by new objects for the same things.
	*/
	#draw(index, parent, sameObjects) {
		const level = this.levels[index];
		const before = level.rows;
		let rows = this.#host.rows(index, parent);
		const keyword = index === 0 ? this.#keyword : "";
		if (keyword) rows = searchRows(rows, keyword, (row) => this.#host.submenuToSearch(row));
		const scrollTop = level.list.scrollTop;
		const now = drawRows(level.list, rows, this.#host.classes);
		level.rows = now;
		if (level.list.scrollTop !== scrollTop) level.scrollTop = level.list.scrollTop;
		const find = (position) => {
			const row = before[position];
			return findRow(sameObjects ? {
				...row,
				certain: true
			} : row, position, before, now);
		};
		this.#mouse.rowsChanged(index, find);
		return find;
	}
	#mark() {
		this.levels.forEach((level, index) => {
			const highlighted = this.active?.level === index ? this.active.position : -1;
			markRows(level.list, highlighted, level.openPosition, this.#host.classes);
			if (this.#host.ownsFocus) nameHighlighted(level, highlighted);
		});
	}
	/** Opens the next level. `parent` is the row it belongs to. */
	#openLevel(parent) {
		const index = this.levels.length;
		const { classes } = this.#host;
		this.#host.levelOpened?.(index, parent);
		const level = {
			...createLevel(classes, index === 0 ? this.#host.search() : null),
			rows: [],
			openPosition: -1,
			x: 0,
			y: 0,
			placed: false,
			scrollTop: 0
		};
		if (this.#host.ownsFocus) makeFocusable(level, `${this.#id}-${index}`);
		this.levels.push(level);
		this.active = {
			level: index,
			position: -1,
			by: "keyboard"
		};
		level.element.addEventListener("mousedown", (event) => {
			event.stopPropagation();
			if (this.#host.ownsFocus && event.target !== level.input) event.preventDefault();
		});
		level.element.addEventListener("contextmenu", (event) => {
			event.stopPropagation();
			if (event.target !== level.input) event.preventDefault();
		});
		level.element.addEventListener("click", (event) => {
			const row = this.locate(event.target);
			if (row) this.run(row.level, row.position);
		});
		level.list.addEventListener("scroll", () => this.#mouse.listScrolled(level));
		level.input?.addEventListener("input", () => this.#search());
		document.body.append(level.element);
		this.#draw(index, parent, true);
		place(this, this.#host, index, {
			x: true,
			y: true
		});
		this.#mark();
		this.#mouse.contentMoved();
		level.input?.focus({ preventScroll: true });
	}
};
export { visibleText as n, Engine as t };
