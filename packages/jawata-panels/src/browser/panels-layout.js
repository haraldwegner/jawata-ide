// The gap between the areas: the spacing of the two split panels Theia builds with spacing 0 (application-shell.js lines 635-641).
// Plain ES module, no Theia import. Lumino lays each area out at its own absolute position, so a margin would move a box and keep its size;
// the spacing of the split layout is what puts the gap between the boxes.
import { GAP_PX } from './panels-style.js';

// The outer split panel (the left side bar, the editor and the right side bar side by side) and the split panel of the bottom panel.
export const SPLIT_PANEL_IDS = ['theia-left-right-split-panel', 'theia-bottom-split-panel'];

/**
 * Sets the spacing of every split panel in the tree under `root` to `gap` pixels. The tree is walked depth first, a parent before its children,
 * each object once. Returns the ids of the split panels it set, in walk order.
 */
export function applyPanelSpacing(root, gap = GAP_PX) {
  const listed = [];
  const seen = new Set();
  const walk = (node) => {
    if (node === null || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (SPLIT_PANEL_IDS.includes(node.id) && node.layout) {
      node.layout.spacing = gap;
      listed.push(node.id);
    }
    const widgets = node.layout && Array.isArray(node.layout.widgets) ? node.layout.widgets : [];
    for (const widget of widgets) walk(widget);
  };
  walk(root);
  return listed;
}
