import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstOverflowingTab, stripFloorWidth, defaultLeftWidth, leftStartPlan, wholeBarHidden, TOGGLE_LEFT_COMMAND_ID, TOGGLE_LEFT_KEYBINDING, LEFT_TAB_WIDTH_PX, SIDE_CONTROLS_WIDTH_PX, LAYOUT_CSS } from '../src/browser/layout-decision.js';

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

test('the layout frontend module calls defaultLeftWidth and leftStartPlan', () => {
  const text = readFileSync(new URL('../src/browser/layout-frontend-module.js', import.meta.url), 'utf8');
  for (const name of ['defaultLeftWidth(', 'leftStartPlan(']) {
    assert.ok(text.includes(name), `the frontend module does not call ${name}`);
  }
});

test('wholeBarHidden is true for the left side bar when it is collapsed', () => {
  assert.equal(wholeBarHidden({ side: 'left', collapsed: true }), true);
});

test('wholeBarHidden is false for the left side bar when it is not collapsed', () => {
  assert.equal(wholeBarHidden({ side: 'left', collapsed: false }), false);
});

test('wholeBarHidden is false for the right side bar, collapsed or not', () => {
  assert.equal(wholeBarHidden({ side: 'right', collapsed: true }), false);
  assert.equal(wholeBarHidden({ side: 'right', collapsed: false }), false);
});

test('TOGGLE_LEFT_COMMAND_ID is the id of Theia toggle of the left panel, and TOGGLE_LEFT_KEYBINDING is ctrlcmd+b', () => {
  assert.equal(TOGGLE_LEFT_COMMAND_ID, 'core.toggle.left.panel');
  assert.equal(TOGGLE_LEFT_KEYBINDING, 'ctrlcmd+b');
});

test('the side panel handler refresh hides the whole left bar after super.refresh when wholeBarHidden says so', () => {
  const text = readFileSync(new URL('../src/browser/layout-frontend-module.js', import.meta.url), 'utf8');
  const head = text.indexOf('  refresh() {');
  assert.ok(head >= 0, 'no refresh() { method head in the frontend module');
  const superAt = text.indexOf('super.refresh();', head);
  const hideAt = text.indexOf('setHidden(true)', superAt);
  assert.ok(text.indexOf('wholeBarHidden(', head) > head, 'refresh does not call wholeBarHidden(');
  assert.ok(superAt > head && hideAt > superAt, 'refresh does not call setHidden(true) after super.refresh()');
});

test('the side panel handler refresh shows the left container before super.refresh when the tab bar has a current title', () => {
  const text = readFileSync(new URL('../src/browser/layout-frontend-module.js', import.meta.url), 'utf8');
  const head = text.indexOf('  refresh() {');
  const showAt = text.indexOf('setHidden(false)', head);
  const superAt = text.indexOf('super.refresh();', head);
  assert.ok(showAt > head && showAt < superAt, 'refresh does not call setHidden(false) before super.refresh()');
});

test('the layout frontend module registers the toggle command with its keybinding and binds the keybinding and menu contributions', () => {
  const text = readFileSync(new URL('../src/browser/layout-frontend-module.js', import.meta.url), 'utf8');
  assert.ok(text.includes('TOGGLE_LEFT_COMMAND_ID') && text.includes('TOGGLE_LEFT_KEYBINDING'), 'the module does not register the toggle command with its keybinding');
  assert.ok(text.includes('bind(KeybindingContribution)'), 'the module does not bind KeybindingContribution');
  assert.ok(text.includes('bind(MenuContribution)'), 'the module does not bind MenuContribution');
});

test('the capped folded width is gone: neither side bar module nor layout decision names foldedMaxWidthStyle or foldedLeftWidth', () => {
  for (const file of ['../src/browser/layout-decision.js', '../src/browser/layout-frontend-module.js']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.ok(!text.includes('foldedMaxWidthStyle'), `${file} still names foldedMaxWidthStyle`);
    assert.ok(!text.includes('foldedLeftWidth'), `${file} still names foldedLeftWidth`);
  }
  assert.equal(defaultLeftWidth({ tabCount: 6 }), 353);
});
