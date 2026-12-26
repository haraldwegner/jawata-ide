import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstOverflowingTab, stripFloorWidth, defaultLeftWidth, leftStartPlan, foldedLeftWidth, foldedMaxWidthStyle, LEFT_TAB_WIDTH_PX, SIDE_CONTROLS_WIDTH_PX, LAYOUT_CSS } from '../src/browser/layout-decision.js';

/** Tabs laid out one after another at the given width, as the strip lays them. */
const tabsOf = (count, width) => Array.from({ length: count }, (_, i) => ({ offsetLeft: i * width, offsetWidth: width }));

/** The body of the first CSS rule of the text whose selector is given, from its opening brace to its closing one. */
function ruleBody(css, selector) {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `no rule for ${selector}`);
  return css.slice(at, css.indexOf('}', at));
}

test('defaultLeftWidth of six tabs is 353 and of seven tabs is 397', () => {
  assert.equal(defaultLeftWidth({ tabCount: 6 }), 353);
  assert.equal(defaultLeftWidth({ tabCount: 7 }), 397);
});

test('LEFT_TAB_WIDTH_PX is 44 and SIDE_CONTROLS_WIDTH_PX is 89', () => {
  assert.equal(LEFT_TAB_WIDTH_PX, 44);
  assert.equal(SIDE_CONTROLS_WIDTH_PX, 89);
});

test('six left tabs of LEFT_TAB_WIDTH_PX fit the tab bar of the default width, and the old 328 px panel with 64 px tabs puts the fourth tab behind the menu', () => {
  assert.equal(firstOverflowingTab(tabsOf(6, LEFT_TAB_WIDTH_PX), defaultLeftWidth({ tabCount: 6 }) - SIDE_CONTROLS_WIDTH_PX), -1);
  assert.equal(firstOverflowingTab(tabsOf(6, 64), 328 - SIDE_CONTROLS_WIDTH_PX), 3);
});

test('LAYOUT_CSS gives the left tabs a width, min-width and max-width of LEFT_TAB_WIDTH_PX with no padding, and their icons that width', () => {
  const px = `${LEFT_TAB_WIDTH_PX}px`;
  const tab = ruleBody(LAYOUT_CSS, '.lm-TabBar.theia-app-left.jawata-sidebar-left .lm-TabBar-tab');
  for (const declaration of [`width: ${px};`, `min-width: ${px};`, `max-width: ${px};`, 'padding-left: 0;', 'padding-right: 0;', 'box-sizing: border-box;']) {
    assert.ok(new RegExp(`(^|[\\s{;])${declaration.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(tab), `the left tab rule lacks ${declaration}`);
  }
  const icon = ruleBody(LAYOUT_CSS, '.lm-TabBar.theia-app-left.jawata-sidebar-left .lm-TabBar-tabIcon');
  assert.ok(new RegExp(`(^|[\\s{;])width: ${px};`).test(icon), `the left icon rule has no width of ${px}`);
});

test('leftStartPlan opens the Explorer for no saved layout with and without a workspace, and not for a saved layout', () => {
  assert.equal(leftStartPlan({ hasSavedLayout: false, hasWorkspace: false }).openExplorer, true);
  assert.equal(leftStartPlan({ hasSavedLayout: false, hasWorkspace: true }).openExplorer, true);
  assert.equal(leftStartPlan({ hasSavedLayout: true, hasWorkspace: true }).openExplorer, false);
});

test('foldedLeftWidth of six and seven tabs equals the default width, so the folded side bar holds exactly the icon row', () => {
  assert.equal(foldedLeftWidth({ tabCount: 6 }), 353);
  assert.equal(foldedLeftWidth({ tabCount: 7 }), 397);
  assert.equal(foldedLeftWidth({ tabCount: 6 }), defaultLeftWidth({ tabCount: 6 }));
  assert.equal(foldedLeftWidth({ tabCount: 7 }), defaultLeftWidth({ tabCount: 7 }));
});

test('the layout frontend module calls defaultLeftWidth, leftStartPlan and foldedLeftWidth', () => {
  const text = readFileSync(new URL('../src/browser/layout-frontend-module.js', import.meta.url), 'utf8');
  for (const name of ['defaultLeftWidth(', 'leftStartPlan(', 'foldedLeftWidth(']) {
    assert.ok(text.includes(name), `the frontend module does not call ${name}`);
  }
});

test('foldedMaxWidthStyle of a collapsed left side bar of six tabs is 353px and of seven tabs is 397px', () => {
  assert.equal(foldedMaxWidthStyle({ collapsed: true, side: 'left', tabCount: 6 }), '353px');
  assert.equal(foldedMaxWidthStyle({ collapsed: true, side: 'left', tabCount: 7 }), '397px');
});

test('foldedMaxWidthStyle of an open left side bar is the empty string', () => {
  assert.equal(foldedMaxWidthStyle({ collapsed: false, side: 'left', tabCount: 6 }), '');
});

test('foldedMaxWidthStyle of a collapsed right side bar is the empty string', () => {
  assert.equal(foldedMaxWidthStyle({ collapsed: true, side: 'right', tabCount: 6 }), '');
});

test('the folded left ceiling equals its floor: foldedMaxWidthStyle of six tabs is foldedLeftWidth of six tabs in px', () => {
  assert.equal(foldedMaxWidthStyle({ collapsed: true, side: 'left', tabCount: 6 }), `${foldedLeftWidth({ tabCount: 6 })}px`);
});

test('the layout frontend module sets style.maxWidth from foldedMaxWidthStyle inside applyStripFloor, before this.container.fit()', () => {
  const text = readFileSync(new URL('../src/browser/layout-frontend-module.js', import.meta.url), 'utf8');
  assert.ok(text.includes('foldedMaxWidthStyle('), 'the frontend module does not call foldedMaxWidthStyle(');
  assert.ok(text.includes('style.maxWidth'), 'the frontend module does not set style.maxWidth');
  const head = text.indexOf('applyStripFloor() {');
  const call = text.indexOf('foldedMaxWidthStyle(', head);
  const fit = text.indexOf('this.container.fit()', head);
  assert.ok(head >= 0, 'no applyStripFloor() { method head');
  assert.ok(call > head && call < fit, 'the foldedMaxWidthStyle call does not lie inside applyStripFloor before this.container.fit()');
});
