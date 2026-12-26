import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutFor, firstOverflowingTab, stripFloorWidth, LAYOUT_CSS } from '../src/browser/layout-decision.js';

test('left and right both answer horizontal and top-to-bottom, with different sideClass values that start with jawata-sidebar-', () => {
  const left = layoutFor('left');
  const right = layoutFor('right');
  assert.equal(left.orientation, 'horizontal');
  assert.equal(right.orientation, 'horizontal');
  assert.equal(left.containerDirection, 'top-to-bottom');
  assert.equal(right.containerDirection, 'top-to-bottom');
  assert.notEqual(left.sideClass, right.sideClass);
  assert.ok(left.sideClass.startsWith('jawata-sidebar-'));
  assert.ok(right.sideClass.startsWith('jawata-sidebar-'));
});

test('layoutFor throws an Error for a side that is not left or right', () => {
  assert.throws(() => layoutFor('top'), Error);
});

test('layoutFor answers the stripClass jawata-sidebar-strip for both sides', () => {
  assert.equal(layoutFor('left').stripClass, 'jawata-sidebar-strip');
  assert.equal(layoutFor('right').stripClass, 'jawata-sidebar-strip');
});

test('firstOverflowingTab answers the index of the first tab past the available width, or -1', () => {
  const tabs = [
    { offsetLeft: 0, offsetWidth: 48 },
    { offsetLeft: 48, offsetWidth: 48 },
    { offsetLeft: 96, offsetWidth: 48 },
  ];
  assert.equal(firstOverflowingTab(tabs, 100), 2);
  assert.equal(firstOverflowingTab(tabs, 144), -1);
  assert.equal(firstOverflowingTab([], 100), -1);
});

test('LAYOUT_CSS holds the strip selector, a row direction and max-width none', () => {
  assert.ok(LAYOUT_CSS.includes('.jawata-sidebar-strip'));
  assert.ok(LAYOUT_CSS.includes('flex-direction: row'));
  assert.ok(LAYOUT_CSS.includes('max-width: none'));
});

test('LAYOUT_CSS names the current tab of each side with lm-mod-current under the side bar class, the strip with the container class, and no p-mod-current', () => {
  assert.ok(LAYOUT_CSS.includes('.lm-TabBar.theia-app-left.jawata-sidebar-left .lm-TabBar-tab.lm-mod-current'));
  assert.ok(LAYOUT_CSS.includes('.lm-TabBar.theia-app-right.jawata-sidebar-right .lm-TabBar-tab.lm-mod-current'));
  assert.ok(LAYOUT_CSS.includes('.theia-app-sidebar-container.jawata-sidebar-strip'));
  assert.equal(LAYOUT_CSS.includes('p-mod-current'), false);
});

test('stripFloorWidth answers 432 for a collapsed panel with 7 tabs and 2 menus at a tab width of 48', () => {
  assert.equal(stripFloorWidth({ collapsed: true, tabCount: 7, menuCount: 2, tabWidth: 48 }), 432);
});

test('stripFloorWidth answers 48 for a collapsed panel with 0 tabs and 0 menus', () => {
  assert.equal(stripFloorWidth({ collapsed: true, tabCount: 0, menuCount: 0, tabWidth: 48 }), 48);
});

test('stripFloorWidth answers 48 for an expanded panel whatever its tab and menu counts', () => {
  assert.equal(stripFloorWidth({ collapsed: false, tabCount: 7, menuCount: 2, tabWidth: 48 }), 48);
});

test('LAYOUT_CSS prefixes the collapsed-panel selectors of both sides with #theia-app-shell', () => {
  assert.ok(LAYOUT_CSS.includes('#theia-app-shell #theia-left-content-panel.theia-mod-collapsed'));
  assert.ok(LAYOUT_CSS.includes('#theia-app-shell #theia-right-content-panel.theia-mod-collapsed'));
});

test('LAYOUT_CSS holds a strip menu rule whose declaration is flex-direction: row', () => {
  const start = LAYOUT_CSS.indexOf('.jawata-sidebar-strip .theia-sidebar-menu');
  assert.ok(start >= 0, 'selector .jawata-sidebar-strip .theia-sidebar-menu is missing');
  const rule = LAYOUT_CSS.slice(start, LAYOUT_CSS.indexOf('}', start));
  assert.ok(rule.includes('flex-direction: row'));
});
