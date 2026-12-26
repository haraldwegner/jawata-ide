// The decisions of the jawata side bars, as plain functions with no Theia import, so the tests run without the app.
// layout-frontend-module.js applies them to Theia's side panel handler.

// The width of one tab of the left icon row: the 48 px icon and no padding (the chief engineer's ruling of the layout2 piece).
export const LEFT_TAB_WIDTH_PX = 44;
// The width of the left strip's other controls: the overflow menu and the gear, beside the tabs.
export const SIDE_CONTROLS_WIDTH_PX = 89;
// The width of a folded left side bar: Theia's own folded shape, a single column of icons 48 px wide.
export const FOLDED_LEFT_WIDTH_PX = 48;

// The minimum body height of a view of the side bars, in pixels, and the views it applies to. Why: Theia reads a part's minimum
// height from the computed min-height of the part's .body element at every layout (node_modules/@theia/core/lib/browser/view-container.js
// lines 985-992), while initialSize is a weight applied once, so a view can be squeezed to about 60 px. Read from Theia's source;
// settled at the window run.
export const VIEW_MIN_HEIGHT_PX = 300;
export const MIN_HEIGHT_VIEW_IDS = ['jawataChat.wizard', 'jawataChat.screens'];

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
#theia-app-shell #theia-left-content-panel.theia-mod-collapsed .theia-app-sidebar-container.jawata-sidebar-strip {
  flex-direction: column;
  height: auto;
  min-height: 0;
  max-height: none;
  width: ${FOLDED_LEFT_WIDTH_PX}px;
  min-width: ${FOLDED_LEFT_WIDTH_PX}px;
  max-width: ${FOLDED_LEFT_WIDTH_PX}px;
}
.jawata-sidebar-strip .theia-sidebar-menu {
  flex-direction: row;
}
.lm-TabBar.theia-app-left.jawata-sidebar-left .lm-TabBar-tab {
  width: ${LEFT_TAB_WIDTH_PX}px;
  min-width: ${LEFT_TAB_WIDTH_PX}px;
  max-width: ${LEFT_TAB_WIDTH_PX}px;
  padding-left: 0;
  padding-right: 0;
  box-sizing: border-box;
}
.lm-TabBar.theia-app-left.jawata-sidebar-left .lm-TabBar-tabIcon {
  width: ${LEFT_TAB_WIDTH_PX}px;
}
.lm-TabBar.theia-app-left.jawata-sidebar-left .lm-TabBar-tab.lm-mod-current,
.lm-TabBar.theia-app-right.jawata-sidebar-right .lm-TabBar-tab.lm-mod-current {
  box-shadow: 0 -2px 0 var(--theia-activityBar-activeBorder) inset;
}
` + MIN_HEIGHT_VIEW_IDS.map((id) => `.theia-view-container .part[id$=":${id}"]:not(.collapsed) > .body {
  min-height: ${VIEW_MIN_HEIGHT_PX}px;
}
`).join('');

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

/** The default width of the left side bar: every tab of the icon row at its LEFT_TAB_WIDTH_PX, and the side controls beside them. */
export function defaultLeftWidth({ tabCount }) {
  return tabCount * LEFT_TAB_WIDTH_PX + SIDE_CONTROLS_WIDTH_PX;
}

/** Whether the left side bar starts open on the Explorer: on a first start (no saved layout), whether or not a folder is open. */
export function leftStartPlan({ hasSavedLayout }) {
  return { openExplorer: !hasSavedLayout };
}

/** The width of a folded left side bar: a single column of icons, whatever the tab count, so the editor takes the freed width. */
export function foldedLeftWidth({ tabCount }) {
  return FOLDED_LEFT_WIDTH_PX;
}

/** The orientation of the left tab bar: vertical while the side bar is folded (a column of icons), horizontal while it is open. */
export function leftBarOrientation({ collapsed }) {
  return collapsed ? 'vertical' : 'horizontal';
}
