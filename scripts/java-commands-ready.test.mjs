// Pins the readiness wait of the Java command check: the extension has finished activating and the palette lists a jawata Java row.
// The new module is imported dynamically inside each test, so a missing module fails each test and not the file load.
// The check source is read as text, as scripts/java-commands-wiring.test.mjs does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./java-commands-check.mjs', import.meta.url), 'utf8');

// The body of a top-level function: from its header to the next top-level function header.
function bodyOf(name) {
  const at = source.indexOf(`async function ${name}(`) >= 0
    ? source.indexOf(`async function ${name}(`)
    : source.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `function ${name} is in the source`);
  const next = source.slice(at + 1).search(/\n(async )?function /);
  return next < 0 ? source.slice(at) : source.slice(at, at + 1 + next);
}

test('readyFailure answers null when the page is not activating and a row holds jawata Java:, in any letter case', async () => {
  const { readyFailure } = await import('./java-commands-ready.mjs');
  assert.equal(readyFailure({ bodyText: 'Java ready', rows: ['JAWATA JAVA: Run Tests'] }), null);
});

test('readyFailure names finished activating while the page says Activating jawata Java, even when a row lists a command', async () => {
  const { readyFailure } = await import('./java-commands-ready.mjs');
  const text = readyFailure({ bodyText: 'Activating jawata Java', rows: ['jawata Java: Update Project'] });
  assert.ok(typeof text === 'string' && text.includes('finished activating'));
});

test('readyFailure names no jawata Java row, with at most three rows each cut at 40 characters', async () => {
  const { readyFailure } = await import('./java-commands-ready.mjs');
  const text = readyFailure({ bodyText: 'Explorer', rows: ['r1', 'r2', 'r3', 'R4-SHOULD-NOT-APPEAR', 'q'.repeat(50)] });
  assert.ok(typeof text === 'string' && text.includes('no jawata Java row'));
  assert.ok(text.includes('r1') && text.includes('r3'));
  assert.equal(text.includes('R4-SHOULD-NOT-APPEAR'), false);
  const long = readyFailure({ bodyText: 'Explorer', rows: ['q'.repeat(50)] });
  assert.ok(long.includes('q'.repeat(40)));
  assert.equal(long.includes('q'.repeat(41)), false);
});

// A page stand-in: evaluate answers the body text when called with no extra argument and the palette rows when called with the selector; keyboard records its calls.
function standIn({ bodies, rows }) {
  const keys = [];
  const bodyReads = [...bodies];
  const rowReads = [...rows];
  return {
    keys,
    async evaluate(fn, ...args) {
      if (args.length === 0) return bodyReads.length > 1 ? bodyReads.shift() : bodyReads[0];
      return rowReads.length > 1 ? rowReads.shift() : rowReads[0];
    },
    keyboard: {
      async press(key) { keys.push(['press', key]); },
      async type(text) { keys.push(['type', text]); },
    },
  };
}

test('waitForExtension resolves at the first ready poll and records F1, the typed prefix and Escape for each poll that was not activating', async () => {
  const { waitForExtension } = await import('./java-commands-ready.mjs');
  let clock = 0;
  const page = standIn({ bodies: ['Activating jawata Java', 'Explorer'], rows: [['jawata Java: Update Project']] });
  await waitForExtension({ page, sleep: async ms => { clock += ms; }, waitMs: 10000, pollMs: 1000, now: () => clock });
  assert.deepEqual(page.keys, [['press', 'F1'], ['type', 'jawata Java: '], ['press', 'Escape']]);
});

test('waitForExtension throws finished activating, at most 150 characters, when the page keeps activating past waitMs', async () => {
  const { waitForExtension } = await import('./java-commands-ready.mjs');
  let clock = 0;
  const page = standIn({ bodies: ['Activating jawata Java'], rows: [[]] });
  await assert.rejects(
    waitForExtension({ page, sleep: async ms => { clock += ms; }, waitMs: 3000, pollMs: 1000, now: () => clock }),
    e => e instanceof Error && e.message.includes('finished activating') && e.message.length <= 150,
  );
});

test('waitForExtension throws no jawata Java row, at most 150 characters, when the page never lists the row', async () => {
  const { waitForExtension } = await import('./java-commands-ready.mjs');
  let clock = 0;
  const page = standIn({ bodies: ['Explorer'], rows: [[]] });
  await assert.rejects(
    waitForExtension({ page, sleep: async ms => { clock += ms; }, waitMs: 3000, pollMs: 1000, now: () => clock }),
    e => e instanceof Error && e.message.includes('no jawata Java row') && e.message.length <= 150,
  );
});

test('the check imports waitForExtension, waits for it after the 3000 ms sleep and before runCommands', () => {
  assert.match(source, /import\s*\{[^}]*\bwaitForExtension\b[^}]*\}\s*from\s*'\.\/java-commands-ready\.mjs'/);
  const at = source.indexOf('waitForExtension(');
  assert.ok(at >= 0, 'waitForExtension( is called');
  assert.ok(source.lastIndexOf('await sleep(3000)', at) >= 0, 'the call follows await sleep(3000)');
  assert.ok(source.indexOf('runCommands(page', at) > at, 'the call comes before runCommands(page');
});

test('snippetsCheck keeps the parsed java.json object and passes it to snippetReading', () => {
  const body = bodyOf('snippetsCheck');
  assert.ok(body.includes('let snippets = {}'));
  assert.ok(body.includes('snippetReading({ snippets, typed: prefix, widgetTexts: [widget] })'));
  assert.equal(source.includes('snippets: prefix ? [prefix] : []'), false);
});

test('the settingsContext block carries pressChord', () => {
  const start = source.indexOf('const settingsContext = {');
  assert.ok(start >= 0, 'settingsContext is in the source');
  const block = source.slice(start, source.indexOf('};', start));
  assert.ok(block.includes('pressChord'));
});

test('snippetReading answers an ok line for the real java.json shape with the main prefix', async () => {
  const { snippetReading } = await import('./java-commands-reads.mjs');
  const line = snippetReading({
    snippets: { main: { prefix: 'main', body: ['x'], description: 'public static void main' } },
    typed: 'main',
    widgetTexts: ['main public static void main (jawata Java)'],
  });
  assert.ok(line.startsWith('READ java-snippet-main: ok'), line);
});
