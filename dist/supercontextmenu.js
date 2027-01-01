import { n as visibleText, t as Engine } from "./engine.js";
// src/items.ts
/** Copies items and their submenus. The `data` of an item is shared with the copy. */
function copyItems(items) {
	return items.map((item) => Array.isArray(item.items) ? {
		...item,
		items: copyItems(item.items)
	} : { ...item });
}
/** All items, including those of submenus. */
function* allItems(items) {
	if (!Array.isArray(items)) return;
	for (const item of items) {
		yield item;
		yield* allItems(item.items);
	}
}
/** Throws if an id is used twice, or is one of those already taken. */
function checkIds(items, taken = []) {
	const ids = new Set(taken);
	for (const { id } of allItems(items)) {
		if (id == null) continue;
		if (ids.has(id)) throw new Error(`Duplicate id "${id}"`);
		ids.add(id);
	}
}
/** The menu's own copy of its items. Every method checks first, so if it throws, nothing has changed. */
var ItemTree = class {
	items;
	constructor(items) {
		this.items = copyItems(items);
		checkIds(this.items);
	}
	update(target, changes) {
		const { item } = this.#find(target);
		if ("id" in changes && changes.id !== item.id) throw new Error("The id of an item can't be changed");
		const [copy] = copyItems([changes]);
		if (Array.isArray(copy.items)) {
			const replaced = new Set(allItems(item.items));
			checkIds(copy.items, this.#ids((other) => !replaced.has(other)));
		}
		for (const [name, value] of Object.entries(copy)) if (value === void 0) delete item[name];
		else item[name] = value;
	}
	add(items, place) {
		const copies = copyItems(Array.isArray(items) ? items : [items]);
		const before = place && "before" in place ? this.#find(place.before) : null;
		const into = place && "into" in place ? this.#find(place.into).item : null;
		checkIds(copies, this.#ids());
		if (before) before.siblings.splice(before.index, 0, ...copies);
		else if (into) into.items = [...into.items ?? [], ...copies];
		else this.items.push(...copies);
	}
	remove(target) {
		const { siblings, index } = this.#find(target);
		siblings.splice(index, 1);
	}
	#ids(include = () => true) {
		return Array.from(allItems(this.items)).filter(include).map((item) => item.id);
	}
	#find(target) {
		const search = (siblings) => {
			for (const [index, item] of siblings.entries()) {
				if (item === target || typeof target === "string" && item.id === target) return {
					item,
					siblings,
					index
				};
				const below = Array.isArray(item.items) ? search(item.items) : null;
				if (below) return below;
			}
			return null;
		};
		const found = search(this.items);
		if (found) return found;
		throw new Error(typeof target === "string" ? `No item with id "${target}"` : "This item is not in the menu");
	}
};
// src/supercontextmenu.ts
var classes = {
	menu: "scm-menu scm-sized",
	search: "scm-search",
	list: "scm-list",
	item: "scm-item",
	parent: "scm-parent",
	disabled: "scm-disabled",
	separator: "scm-separator",
	active: "scm-active",
	open: "scm-open",
	icon: "scm-icon",
	text: "scm-text",
	line: "scm-line scm-tight"
};
function toRow(item) {
	const label = item.label ? String(item.label) : "";
	const html = !!item.html;
	return {
		key: item.id ?? item,
		certain: item.id != null,
		source: item,
		separator: !!item.separator,
		disabled: !!item.disabled,
		submenu: Array.isArray(item.items),
		label,
		html,
		icon: item.icon ?? "",
		text: item.separator ? "" : visibleText(label, html)
	};
}
/** A context menu. TypeScript finds out the type of `data` from the items. */
var ContextMenu = class {
	#tree;
	#engine;
	constructor({ items = [], search = false, autoClose = true } = {}) {
		this.#tree = new ItemTree(items);
		const below = (row) => (row ? row.source.items ?? [] : this.#tree.items).map(toRow);
		this.#engine = new Engine({
			classes,
			ownsFocus: true,
			rows: (_level, parent) => below(parent),
			submenuToSearch: (row) => row.separator ? [] : below(row),
			action: (row) => {
				const item = row.source;
				return item.action ? () => item.action(item, this) : null;
			},
			autoClose: () => autoClose,
			search: () => search ? { placeholder: search !== true && search.placeholder || "Search..." } : null,
			size: () => ({
				minWidth: null,
				maxHeight: null,
				zIndex: null
			})
		});
	}
	/** Opens the menu at the position of an event, or of any object with these two numbers. */
	open(event) {
		this.#engine.open(event.pageX, event.pageY);
	}
	/** Closes the menu and its submenus. */
	close() {
		this.#engine.close();
	}
	get isOpen() {
		return this.#engine.isOpen;
	}
	/** The current items. Use the methods of the menu to change them. */
	get items() {
		return this.#tree.items;
	}
	/** Replaces all items. Submenus stay open if their item is still there. */
	setItems(items) {
		this.#tree = new ItemTree(items);
		this.#engine.redraw();
	}
	/** Changes some properties of an item. A property that is set to `undefined` is removed. */
	update(target, changes) {
		this.#tree.update(target, changes);
		this.#engine.redraw();
	}
	/** Adds one or more items. Without a place, they go to the end. */
	add(items, place) {
		this.#tree.add(items, place);
		this.#engine.redraw();
	}
	remove(target) {
		this.#tree.remove(target);
		this.#engine.redraw();
	}
	/** Closes the menu and removes everything it added to the page. */
	destroy() {
		this.close();
	}
};
export { ContextMenu };
