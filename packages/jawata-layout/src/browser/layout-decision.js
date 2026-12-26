// The decisions of the jawata side bars, as plain functions with no Theia import, so the tests run without the app.
// layout-frontend-module.js applies them to Theia's side panel handler.

// The CSS the layout module injects: the side strip is a row, the tab bars and the collapsed content panels take no maximum width,
// and the current tab of each side has its marker on its bottom edge.
export const LAYOUT_CSS = `
.theia-app-sidebar-container.jawata-sidebar-strip {
  flex-direction: row;
  min-width: 0;
  max-width: none;
  height: var(--theia-private-sidebar-tab-width);
  min-height: var(--theia-private-sidebar-tab-width);
  max-height: var(--theia-private-sidebar-tab-width);
}
.jawata-sidebar-strip .lm-TabBar.theia-app-sides {
  max-width: none;
  min-width: 0;
}
#theia-app-shell #theia-left-content-panel.theia-mod-collapsed,
#theia-app-shell #theia-right-content-panel.theia-mod-collapsed {
  max-width: none;
}
.jawata-sidebar-strip .theia-sidebar-menu {
  flex-direction: row;
}
.lm-TabBar.theia-app-left.jawata-sidebar-left .lm-TabBar-tab.lm-mod-current,
.lm-TabBar.theia-app-right.jawata-sidebar-right .lm-TabBar-tab.lm-mod-current {
  box-shadow: 0 -2px 0 var(--theia-activityBar-activeBorder) inset;
}
`;

const SIDE_CLASSES = { left: 'jawata-sidebar-left', right: 'jawata-sidebar-right' };

/**
 * The layout of one side bar: a horizontal tab bar, its container stacked top to bottom, the strip class and the side's class.
 * Throws an Error naming the side for any side other than left or right.
 */
export function layoutFor(side) {
  if (!Object.hasOwn(SIDE_CLASSES, side)) {
    throw new Error(`layoutFor: no side bar for ${String(side)}; the side is left or right`);
  }
  return {
    orientation: 'horizontal',
    containerDirection: 'top-to-bottom',
    stripClass: 'jawata-sidebar-strip',
    sideClass: SIDE_CLASSES[side],
  };
}

/** The index of the first tab whose right edge passes the available width, or -1 when none does. */
export function firstOverflowingTab(tabs, availableWidth) {
  return tabs.findIndex(tab => tab.offsetLeft + tab.offsetWidth > availableWidth);
}

/**
 * The minimum width in pixels of a side bar's strip: a collapsed panel holds every icon and menu, an expanded one one tab width.
 */
export function stripFloorWidth({ collapsed, tabCount, menuCount, tabWidth }) {
  if (!collapsed) {
    return tabWidth;
  }
  return Math.max(tabWidth, (tabCount + menuCount) * tabWidth);
}
