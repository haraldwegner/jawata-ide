// The rounded panels: the four areas Lumino lays out by element id in Theia 1.78.1. The side bars are read as their containers
// (side-panel-handler.js lines 273-274: icon bar plus dock in one box). The gap between the areas is the spacing of the split panels, set by
// panels-layout.js, not a margin: Lumino positions each area absolutely and keeps its size, so a margin would move the box and leave the areas touching.
// The outer inset is the padding of the left-right split panel. Plain ES module, no Theia import.
export const AREAS = [
  { name: 'editor', selector: '#theia-main-content-panel' },
  { name: 'left side bar', selector: '#theia-left-content-panel' },
  { name: 'right side bar', selector: '#theia-right-content-panel' },
  { name: 'bottom panel', selector: '#theia-bottom-content-panel' },
];

export const RADIUS_PX = 8;
export const GAP_PX = 8;

const SELECTORS = AREAS.map(area => area.selector).join(',\n');

// The last two rules keep the left side bar's icon row fixed. Its content panel gets overflow clip, which cannot be scrolled (overflow hidden
// still moves scrollTop when a child is scrolled into view), and its panel child, other than the icon row, has min-height 0, so the layout gives
// it the height left after the 48 px icon row. The 52 px overflow is settled at the window run, not here.
export const PANELS_CSS = `#theia-app-shell {
  background: var(--theia-titleBar-activeBackground, #3c3c3c);
}
#theia-left-right-split-panel {
  padding: ${GAP_PX}px;
  box-sizing: border-box;
}
${SELECTORS} {
  border-radius: ${RADIUS_PX}px;
  overflow: hidden;
}
#theia-left-content-panel,
#theia-bottom-content-panel {
  background: var(--theia-editor-background);
}
#theia-left-content-panel .theia-side-panel,
#theia-left-side-panel,
#theia-bottom-content-panel .terminal-container {
  background: var(--theia-editor-background);
}
#theia-bottom-content-panel .xterm .xterm-screen canvas {
  border: 1px solid var(--theia-editor-background);
}
#theia-bottom-content-panel .xterm .xterm-screen canvas.xterm-link-layer {
  border: none;
}
#theia-left-content-panel {
  overflow: clip;
}
#theia-left-content-panel > .lm-Panel:not(.theia-app-sidebar-container) {
  min-height: 0;
}
`;
