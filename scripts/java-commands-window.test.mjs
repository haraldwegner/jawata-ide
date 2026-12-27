// The Java window check's helpers for the palette and the explorer: the palette reading, the explorer rows, and opening folders that hide a node.
// The stand-in page answers its evaluate calls with scripted values in order and records its mouse clicks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  paletteReading, paletteRowsOf, rowMatches, scanRows, clickRevealedNode,
} from './java-commands-window.mjs';

// A page stand-in: evaluate answers the scripted values in order and records its arguments; mouse.click records its points.
function standIn(answers) {
  const evaluated = [];
  const clicks = [];
  const reads = [...answers];
  return {
    evaluated,
    clicks,
    async evaluate(fn, ...args) {
      evaluated.push(args);
      return reads.length > 1 ? reads.shift() : reads[0];
    },
    mouse: {
      async click(x, y) { clicks.push({ x, y }); },
    },
  };
}

// The centre of a box.
function centre(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// An explorer row with its text, its box and its toggle (or null).
function row(text, box, toggle = null) {
  return { text, box, toggle };
}

test('paletteReading answers null when a row contains the typed text, also in another letter case', () => {
  assert.equal(paletteReading({ typed: 'run tests', rows: ['Java: Run Tests', 'Foo'] }), null);
  assert.equal(paletteReading({ typed: 'RUN TESTS', rows: ['Java: run tests'] }), null);
});

test('paletteReading names the typed text and the first three rows when no row holds it', () => {
  const message = paletteReading({ typed: 'Missing', rows: ['alpha', 'beta', 'gamma', 'delta'] });
  assert.equal(message, 'the palette lists no row for "Missing"; rows: alpha | beta | gamma');
  assert.ok(!message.includes('delta'));
});

test('paletteReading answers rows: none for an empty list', () => {
  assert.equal(paletteReading({ typed: 'x', rows: [] }), 'the palette lists no row for "x"; rows: none');
});

test('paletteReading cuts a row of 100 characters to 60', () => {
  const long = 'x'.repeat(100);
  const message = paletteReading({ typed: 'nope', rows: [long] });
  assert.ok(message.includes('x'.repeat(60)));
  assert.ok(!message.includes('x'.repeat(61)));
});

test('paletteRowsOf passes the palette row selector to evaluate and answers what the page answers', async () => {
  const page = standIn([['Java: Run Tests', 'Foo']]);
  const rows = await paletteRowsOf(page);
  assert.deepEqual(rows, ['Java: Run Tests', 'Foo']);
  assert.ok(page.evaluated.some(args => args.includes('.quick-input-list .monaco-list-row')));
});

test('rowMatches: Pasted.java equals, src/main/java/demo matches demo, xdemo does not, spaces are trimmed', () => {
  assert.equal(rowMatches('Pasted.java', 'Pasted.java'), true);
  assert.equal(rowMatches('src/main/java/demo', 'demo'), true);
  assert.equal(rowMatches('xdemo', 'demo'), false);
  assert.equal(rowMatches(' b ', 'b'), true);
});

test('scanRows answers the centre of the first matching row', () => {
  const rows = [
    row('src', { x: 0, y: 0, width: 100, height: 20 }),
    row('Pasted.java', { x: 40, y: 20, width: 100, height: 20 }),
    row('Pasted.java', { x: 40, y: 40, width: 100, height: 20 }),
  ];
  assert.deepEqual(scanRows(rows, 'Pasted.java').point, centre({ x: 40, y: 20, width: 100, height: 20 }));
});

test('scanRows answers a null point when no row matches', () => {
  const rows = [row('src', { x: 0, y: 0, width: 100, height: 20 })];
  assert.equal(scanRows(rows, 'Pasted.java').point, null);
});

test('scanRows lists the collapsed toggles top-down, a lower toggle first in the array', () => {
  const rows = [
    row('lower', { x: 0, y: 200, width: 100, height: 20 },
      { x: 5, y: 200, width: 10, height: 10, collapsed: true }),
    row('upper', { x: 0, y: 50, width: 100, height: 20 },
      { x: 5, y: 50, width: 10, height: 10, collapsed: true }),
  ];
  assert.deepEqual(scanRows(rows, 'none').toggles, [centre({ x: 5, y: 50, width: 10, height: 10 }),
    centre({ x: 5, y: 200, width: 10, height: 10 })]);
});

test('scanRows does not list a toggle whose collapsed is false', () => {
  const rows = [
    row('open', { x: 0, y: 50, width: 100, height: 20 },
      { x: 5, y: 50, width: 10, height: 10, collapsed: false }),
  ];
  assert.deepEqual(scanRows(rows, 'none').toggles, []);
});

test('clickRevealedNode clicks a collapsed toggle, then the row once it shows, and waits settleMs after each click', async () => {
  const toggleBox = { x: 5, y: 20, width: 10, height: 10 };
  const rowBox = { x: 40, y: 60, width: 100, height: 20 };
  const first = [row('demo', { x: 0, y: 0, width: 100, height: 20 },
    { x: 5, y: 20, width: 10, height: 10, collapsed: true })];
  const second = [row('Pasted.java', rowBox)];
  const page = standIn([first, second]);
  const sleeps = [];
  await clickRevealedNode({ page, name: 'Pasted.java', sleep: async ms => sleeps.push(ms), settleMs: 5 });
  assert.deepEqual(page.clicks, [centre(toggleBox), centre(rowBox)]);
  assert.deepEqual(sleeps, [5, 5]);
});

test('clickRevealedNode clicks only the row when the first read already holds the name', async () => {
  const rowBox = { x: 40, y: 60, width: 100, height: 20 };
  const page = standIn([[row('Pasted.java', rowBox)]]);
  const sleeps = [];
  await clickRevealedNode({ page, name: 'Pasted.java', sleep: async ms => sleeps.push(ms), settleMs: 5 });
  assert.deepEqual(page.clicks, [centre(rowBox)]);
  assert.deepEqual(sleeps, [5]);
});

test('clickRevealedNode throws at once when no row matches and no collapsed folder is left', async () => {
  const page = standIn([[row('src', { x: 0, y: 0, width: 100, height: 20 })]]);
  await assert.rejects(
    clickRevealedNode({ page, name: 'Pasted.java', sleep: async () => {}, settleMs: 5 }),
    e => e instanceof Error && e.message.startsWith('explorer node Pasted.java not found (no collapsed folder'),
  );
  assert.equal(page.clicks.length, 0);
});

test('clickRevealedNode throws after 3 openings when every read keeps a collapsed toggle with rounds 3', async () => {
  const collapsed = [row('demo', { x: 0, y: 0, width: 100, height: 20 },
    { x: 5, y: 20, width: 10, height: 10, collapsed: true })];
  const page = standIn([collapsed, collapsed, collapsed]);
  await assert.rejects(
    clickRevealedNode({ page, name: 'Pasted.java', sleep: async () => {}, settleMs: 5, rounds: 3 }),
    e => e instanceof Error && e.message === 'explorer node Pasted.java not found after 3 openings',
  );
  assert.equal(page.clicks.length, 3);
});
