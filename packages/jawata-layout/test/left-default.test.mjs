import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstOverflowingTab, stripFloorWidth, defaultLeftWidth, leftStartPlan, foldedLeftWidth } from '../src/browser/layout-decision.js';

/** Tabs laid out one after another at the given width, as the strip lays them. */
const tabsOf = (count, width) => Array.from({ length: count }, (_, i) => ({ offsetLeft: i * width, offsetWidth: width }));

test('defaultLeftWidth of seven tabs and no menus at a tab width of 48 is at least 336, and all seven tabs fit in it', () => {
  const width = defaultLeftWidth({ tabCount: 7, menuCount: 0, tabWidth: 48 });
  assert.ok(width >= 336, `width ${width} is under 336`);
  assert.equal(firstOverflowingTab(tabsOf(7, 48), width), -1);
});

test('defaultLeftWidth grows with two menus by exactly the menus share that stripFloorWidth counts', () => {
  const withMenus = defaultLeftWidth({ tabCount: 7, menuCount: 2, tabWidth: 48 });
  const without = defaultLeftWidth({ tabCount: 7, menuCount: 0, tabWidth: 48 });
  const counted = stripFloorWidth({ collapsed: true, tabCount: 7, menuCount: 2, tabWidth: 48 })
    - stripFloorWidth({ collapsed: true, tabCount: 7, menuCount: 0, tabWidth: 48 });
  assert.equal(withMenus - without, counted);
  assert.equal(withMenus - without, 96);
});

test('leftStartPlan opens the Explorer for no saved layout with and without a workspace, and not for a saved layout', () => {
  assert.equal(leftStartPlan({ hasSavedLayout: false, hasWorkspace: false }).openExplorer, true);
  assert.equal(leftStartPlan({ hasSavedLayout: false, hasWorkspace: true }).openExplorer, true);
  assert.equal(leftStartPlan({ hasSavedLayout: true, hasWorkspace: true }).openExplorer, false);
});

test('foldedLeftWidth equals the collapsed strip floor for the same counts and is never larger than defaultLeftWidth', () => {
  for (const [tabCount, menuCount] of [[7, 0], [7, 2], [0, 0]]) {
    const counts = { tabCount, menuCount, tabWidth: 48 };
    assert.equal(foldedLeftWidth(counts), stripFloorWidth({ collapsed: true, ...counts }));
    assert.ok(foldedLeftWidth(counts) <= defaultLeftWidth(counts));
  }
});

test('the layout frontend module calls defaultLeftWidth, leftStartPlan and foldedLeftWidth', () => {
  const text = readFileSync(new URL('../src/browser/layout-frontend-module.js', import.meta.url), 'utf8');
  for (const name of ['defaultLeftWidth(', 'leftStartPlan(', 'foldedLeftWidth(']) {
    assert.ok(text.includes(name), `the frontend module does not call ${name}`);
  }
});
