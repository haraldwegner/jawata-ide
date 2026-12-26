import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstOverflowingTab, stripFloorWidth, defaultLeftWidth, leftStartPlan, foldedLeftWidth, leftBarOrientation, FOLDED_LEFT_WIDTH_PX, LEFT_TAB_WIDTH_PX, SIDE_CONTROLS_WIDTH_PX, LAYOUT_CSS } from '../src/browser/layout-decision.js';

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

test('foldedLeftWidth is FOLDED_LEFT_WIDTH_PX, 48 px, for six and seven tabs alike', () => {
  assert.equal(FOLDED_LEFT_WIDTH_PX, 48);
  assert.equal(foldedLeftWidth({ tabCount: 6 }), 48);
  assert.equal(foldedLeftWidth({ tabCount: 7 }), 48);
});

test('a folded left side bar is at least 300 px narrower than the default width for six tabs', () => {
  assert.ok(defaultLeftWidth({ tabCount: 6 }) - foldedLeftWidth({ tabCount: 6 }) >= 300);
});

test('leftBarOrientation is vertical for a collapsed left bar and horizontal for an open one', () => {
  assert.equal(leftBarOrientation({ collapsed: true }), 'vertical');
  assert.equal(leftBarOrientation({ collapsed: false }), 'horizontal');
});

test('LAYOUT_CSS gives the folded left side bar a column of FOLDED_LEFT_WIDTH_PX width with no height floor', () => {
  const px = `${FOLDED_LEFT_WIDTH_PX}px`;
  const body = ruleBody(LAYOUT_CSS, '#theia-app-shell #theia-left-content-panel.theia-mod-collapsed .theia-app-sidebar-container.jawata-sidebar-strip');
  for (const declaration of ['flex-direction: column;', 'height: auto;', 'min-height: 0;', 'max-height: none;', `width: ${px};`, `min-width: ${px};`, `max-width: ${px};`]) {
    assert.ok(new RegExp(`(^|[\\s{;])${declaration.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(body), `the folded rule lacks ${declaration}`);
  }
});

test('the layout frontend module calls defaultLeftWidth, leftStartPlan and foldedLeftWidth', () => {
  const text = readFileSync(new URL('../src/browser/layout-frontend-module.js', import.meta.url), 'utf8');
  for (const name of ['defaultLeftWidth(', 'leftStartPlan(', 'foldedLeftWidth(']) {
    assert.ok(text.includes(name), `the frontend module does not call ${name}`);
  }
});
