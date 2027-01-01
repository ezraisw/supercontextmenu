import { n as visibleText, t as Engine } from "./engine.js";
// src/compat.ts
var classes = {
	menu: "scm-menu context-menu",
	search: "scm-search context-menu-search",
	list: "scm-list context-menu-options",
	item: "scm-item context-menu-option",
	parent: "scm-parent context-menu-submenu",
	disabled: "scm-disabled context-menu-disabled",
	separator: "scm-separator context-menu-separator",
	active: "scm-active active",
	open: "scm-open active-submenu",
	icon: "scm-icon option-icon",
	text: "scm-text option-text",
	line: "scm-line option-separator"
};
var toLength = (value) => typeof value === "number" ? `${value}px` : value;
/** Creates an object with the same functions and settings as the jQuery version had. */
function createSuperCm() {
	const settings = {
		minWidth: null,
		maxHeight: null,
		autoClose: false,
		searchBar: false,
		searchBarPlaceholder: "Search...",
		zIndex: 50,
		htmlLabels: false
	};
	/** The options of each open level. Editing changes only these, and a redraw shows them. */
	const levels = [];
	let firstOptions = [];
	const toRow = (option) => {
		const label = option.label ? String(option.label) : "";
		return {
			key: option,
			certain: false,
			source: option,
			separator: !!option.separator,
			disabled: !!option.disabled,
			submenu: !!option.submenu,
			label,
			html: settings.htmlLabels,
			icon: option.icon ? [option.icon].flat().join(" ") : "",
			text: visibleText(label, settings.htmlLabels)
		};
	};
	const engine = new Engine({
		classes,
		ownsFocus: false,
		rows: (level) => levels[level].map(toRow),
		submenuToSearch: (row) => (row.source.submenu || []).map(toRow),
		action: (row, level, position) => {
			const option = row.source;
			return option.action ? () => option.action(option, level, position) : null;
		},
		autoClose: () => settings.autoClose,
		search: () => settings.searchBar ? { placeholder: settings.searchBarPlaceholder } : null,
		size: (level) => ({
			minWidth: toLength(settings.minWidth),
			maxHeight: toLength(settings.maxHeight) ?? "none",
			zIndex: String(settings.zIndex + level)
		}),
		levelOpened: (level, parent) => {
			levels[level] = parent ? parent.source.submenu : firstOptions;
		},
		levelClosed: (level) => {
			levels.length = level;
		}
	});
	if (typeof document !== "undefined") engine.listenFromNowOn();
	const optionsOf = (level) => {
		const options = levels[level];
		if (!options) throw new Error(`Menu level ${level} is not open`);
		return options;
	};
	return {
		settings,
		createMenu(options, event) {
			firstOptions = options;
			engine.open(event.pageX, event.pageY);
		},
		destroyMenu() {
			engine.close();
		},
		updateMenu(repositionX, repositionY) {
			engine.redraw({
				x: repositionX,
				y: repositionY
			});
		},
		updateMenuIndex(level, repositionX, repositionY) {
			optionsOf(level);
			engine.redraw({
				level,
				x: repositionX,
				y: repositionY
			});
		},
		getMenuOptions(level) {
			return optionsOf(level);
		},
		addMenuOption(level, option, position) {
			const options = optionsOf(level);
			options.splice(position === void 0 ? options.length : position, 0, option);
		},
		addMenuOptions(level, options, position) {
			if (position === void 0) levels[level] = optionsOf(level).concat(options);
			else optionsOf(level).splice(position, 0, ...[options].flat());
		},
		deleteMenuOption(level, position) {
			optionsOf(level).splice(position, 1);
		},
		setMenuOption(level, position, option) {
			optionsOf(level)[position] = option;
		},
		setMenuOptions(level, options) {
			optionsOf(level);
			levels[level] = options;
		},
		isOpen() {
			return engine.isOpen;
		}
	};
}
export { createSuperCm };
