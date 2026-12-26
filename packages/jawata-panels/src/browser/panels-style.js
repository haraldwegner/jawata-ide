// The rounded and inset panels: the four areas Lumino lays out by element id in Theia 1.78.1
// (theia-dock-panel.js lines 24-25, side-panel-handler.js line 137). Plain ES module, no Theia import.
export const AREAS = [
  { name: 'editor', selector: '#theia-main-content-panel' },
  { name: 'left side bar', selector: '#theia-left-side-panel' },
  { name: 'right side bar', selector: '#theia-right-side-panel' },
  { name: 'bottom panel', selector: '#theia-bottom-content-panel' },
];

export const RADIUS_PX = 8;
export const INSET_PX = 4;

const SELECTORS = AREAS.map(area => area.selector).join(',\n');

export const PANELS_CSS = `${SELECTORS} {
  border-radius: ${RADIUS_PX}px;
  margin: ${INSET_PX}px;
  box-sizing: border-box;
  overflow: hidden;
}
`;
