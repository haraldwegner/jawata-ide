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

// The rules of a stylesheet as { selector, body } pairs, in the order the sheet gives them.
function layoutRules(css) {
  return css
    .split('}')
    .map(block => block.trim())
    .filter(block => block.includes('{'))
    .map(block => {
      const at = block.indexOf('{');
      return { selector: block.slice(0, at).trim(), body: block.slice(at + 1).trim() };
    });
}

test('VIEW_MIN_HEIGHT_PX is exactly 300', async () => {
  const { VIEW_MIN_HEIGHT_PX } = await import('../src/browser/layout-decision.js');
  assert.equal(VIEW_MIN_HEIGHT_PX, 300);
});

test('MIN_HEIGHT_VIEW_IDS deep-equals the wizard view and the screens view of jawataChat', async () => {
  const { MIN_HEIGHT_VIEW_IDS } = await import('../src/browser/layout-decision.js');
  assert.deepEqual(MIN_HEIGHT_VIEW_IDS, ['jawataChat.wizard', 'jawataChat.screens']);
});

test('LAYOUT_CSS holds for each view of MIN_HEIGHT_VIEW_IDS an open-part rule with the exact selector and a min-height of 300px', async () => {
  const { MIN_HEIGHT_VIEW_IDS, LAYOUT_CSS: css } = await import('../src/browser/layout-decision.js');
  for (const id of MIN_HEIGHT_VIEW_IDS) {
    const selector = `.theia-view-container .part[id$=":${id}"]:not(.collapsed) > .body`;
    const rule = layoutRules(css).find((r) => r.selector === selector);
    assert.ok(rule, `no rule with the selector ${selector}`);
    assert.ok(rule.body.includes('min-height: 300px'), `the rule for ${id} lacks min-height: 300px`);
  }
});

test('LAYOUT_CSS holds the text min-height: 300px exactly 2 times', async () => {
  const { LAYOUT_CSS: css } = await import('../src/browser/layout-decision.js');
  assert.equal(css.split('min-height: 300px').length - 1, 2);
});

test('LAYOUT_CSS still holds the jawata-sidebar-strip selector and flex-direction: row', async () => {
  const { LAYOUT_CSS: css } = await import('../src/browser/layout-decision.js');
  assert.ok(css.includes('.jawata-sidebar-strip'));
  assert.ok(css.includes('flex-direction: row'));
});
