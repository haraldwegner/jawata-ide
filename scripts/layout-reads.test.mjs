import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iconsInRow, rowOnTop, layoutVerdict } from './layout-reads.mjs';

// A rectangle of the given left and top, 20 pixels square.
const icon = (left, top) => ({ left, top, right: left + 20, bottom: top + 20 });
const rect = (left, top, right, bottom) => ({ left, top, right, bottom });

// A good side: three icons in a row on the bar, the bar at the top of the panel, the content under the bar.
const goodRow = [icon(0, 10), icon(30, 10), icon(60, 10)];
const goodBar = rect(0, 100, 200, 130);
const goodPanel = rect(0, 100, 200, 400);
const goodContent = rect(0, 140, 200, 400);

test('iconsInRow: three icons with equal top and strictly increasing left are a row', () => {
  const result = iconsInRow(goodRow);
  assert.equal(result.ok, true, JSON.stringify(result));
});

test('iconsInRow: the stock layout, three icons with equal left and increasing top, is a column', () => {
  const result = iconsInRow([icon(0, 10), icon(0, 40), icon(0, 70)]);
  assert.equal(result.ok, false);
  assert.ok(result.reason.includes('column'), `reason is ${result.reason}`);
});

test('iconsInRow: one icon or no icon is refused as fewer than 2 icons', () => {
  const one = iconsInRow([icon(0, 10)]);
  const none = iconsInRow([]);
  assert.equal(one.ok, false);
  assert.ok(one.reason.includes('fewer than 2'), `reason is ${one.reason}`);
  assert.equal(none.ok, false);
  assert.ok(none.reason.includes('fewer than 2'), `reason is ${none.reason}`);
});

test('rowOnTop: a bar at the panel top, with its bottom above the content top, is on top', () => {
  const result = rowOnTop(goodBar, goodPanel, goodContent);
  assert.equal(result.ok, true, JSON.stringify(result));
});

test('rowOnTop: a bar more than 1 pixel under the panel top is below; with no content (collapsed) the bar at the top is on top', () => {
  const under = rowOnTop(rect(0, 110, 200, 140), goodPanel, goodContent);
  assert.equal(under.ok, false);
  assert.ok(under.reason.includes('below'), `reason is ${under.reason}`);
  const collapsed = rowOnTop(goodBar, goodPanel, null);
  assert.equal(collapsed.ok, true, JSON.stringify(collapsed));
});

test('layoutVerdict: a good reading gives one READ ok line per side; a stock right side gives a READ FAIL line and failed', () => {
  const good = {
    icons: goodRow,
    bar: goodBar,
    panel: goodPanel,
    content: goodContent,
  };
  const ok = layoutVerdict({ left: good, right: good });
  assert.equal(ok.lines.length, 2);
  assert.equal(ok.lines[0], 'READ left: ok');
  assert.equal(ok.lines[1], 'READ right: ok');
  assert.equal(ok.failed, false);

  const stock = { ...good, icons: [icon(0, 10), icon(0, 40), icon(0, 70)] };
  const bad = layoutVerdict({ left: good, right: stock });
  assert.equal(bad.lines.length, 2);
  assert.ok(bad.lines[1].startsWith('READ right: FAIL'), bad.lines[1]);
  assert.equal(bad.failed, true);
});

test('layoutVerdict: a left and a right side whose icons are a column give READ left and READ right FAIL lines with icons in a column, and failed is true', () => {
  const column = [icon(0, 10), icon(0, 40), icon(0, 70)];
  const side = { icons: column, bar: goodBar, panel: goodPanel, content: goodContent };
  const verdict = layoutVerdict({ left: side, right: side });
  assert.ok(verdict.lines[0].startsWith('READ left: FAIL icons in a column'), verdict.lines[0]);
  assert.ok(verdict.lines[1].startsWith('READ right: FAIL icons in a column'), verdict.lines[1]);
  assert.equal(verdict.failed, true);
});
