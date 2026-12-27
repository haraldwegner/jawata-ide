// Pins the wiring of the Java command check: the helper modules it imports and the places it calls them.
// It reads scripts/java-commands-check.mjs as text, as scripts/java-commands-check.test.mjs does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./java-commands-check.mjs', import.meta.url), 'utf8');

// The body of a top-level function: from its header to the next top-level function header.
function bodyOf(name) {
  const start = source.indexOf(`async function ${name}(`) >= 0
    ? source.indexOf(`async function ${name}(`)
    : source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `function ${name} is in the source`);
  const next = source.slice(start + 1).search(/\n(async )?function /);
  return next < 0 ? source.slice(start) : source.slice(start, start + 1 + next);
}

test('the source imports pressChord from the keys module', () => {
  assert.match(source, /import\s*\{[^}]*\bpressChord\b[^}]*\}\s*from\s*'\.\/java-commands-keys\.mjs'/);
});

test('the source imports the four preflight helpers from the preflight module', () => {
  assert.match(source, /import\s*\{[^}]*\bserveGate\b[^}]*\}\s*from\s*'\.\/java-commands-preflight\.mjs'/);
  assert.match(source, /import\s*\{[^}]*\bbridgeGate\b[^}]*\}\s*from\s*'\.\/java-commands-preflight\.mjs'/);
  assert.match(source, /import\s*\{[^}]*\bstartBridgeOf\b[^}]*\}\s*from\s*'\.\/java-commands-preflight\.mjs'/);
  assert.match(source, /import\s*\{[^}]*\bserverFailureLines\b[^}]*\}\s*from\s*'\.\/java-commands-preflight\.mjs'/);
});

test('the source imports the three window helpers from the window module', () => {
  assert.match(source, /import\s*\{[^}]*\bpaletteReading\b[^}]*\}\s*from\s*'\.\/java-commands-window\.mjs'/);
  assert.match(source, /import\s*\{[^}]*\bpaletteRowsOf\b[^}]*\}\s*from\s*'\.\/java-commands-window\.mjs'/);
  assert.match(source, /import\s*\{[^}]*\bclickRevealedNode\b[^}]*\}\s*from\s*'\.\/java-commands-window\.mjs'/);
});

test('the source holds no direct keyboard press of a Control chord', () => {
  assert.equal(source.includes("page.keyboard.press('Control+"), false);
});

test('the source presses Control+C, Control+V, Control+P and Control+Space through pressChord', () => {
  assert.ok(source.includes("pressChord(page, 'Control+C')"));
  assert.ok(source.includes("pressChord(page, 'Control+V')"));
  assert.ok(source.includes("pressChord(page, 'Control+P')"));
  assert.ok(source.includes("pressChord(page, 'Control+Space')"));
});

test('the snippets check is called inside a try that answers READ java-cmd-snippets: FAIL on a throw', () => {
  assert.match(source, /wanted\('java-cmd-snippets'\)[\s\S]*?try \{[\s\S]*?snippetsCheck\(page, folders\)[\s\S]*?READ java-cmd-snippets: FAIL/);
});

test('main checks the serve file and the bridge, each answering return 2, before freshFixtures', () => {
  const body = bodyOf('main');
  const iServe = body.indexOf('serveGate(');
  const iBridge = body.indexOf('bridgeGate(');
  const iFresh = body.indexOf('freshFixtures(javaCommand)');
  assert.ok(iServe >= 0, 'serveGate( is called in main');
  assert.ok(iBridge >= 0, 'bridgeGate( is called in main');
  assert.ok(iFresh > iServe, 'serveGate( comes before freshFixtures(javaCommand)');
  assert.ok(iFresh > iBridge, 'bridgeGate( comes before freshFixtures(javaCommand)');
  assert.ok(body.slice(iServe, iFresh).includes('return 2'), 'the serve gate answers return 2');
  assert.ok(body.slice(iBridge, iFresh).includes('return 2'), 'the bridge gate answers return 2');
});

test('runPalette reads the palette with paletteReading and paletteRowsOf before it presses Enter', () => {
  const body = bodyOf('runPalette');
  const iEnter = body.indexOf("press('Enter')");
  assert.ok(iEnter >= 0, "runPalette presses Enter");
  assert.ok(body.indexOf('paletteReading(') >= 0 && body.indexOf('paletteReading(') < iEnter);
  assert.ok(body.indexOf('paletteRowsOf(') >= 0 && body.indexOf('paletteRowsOf(') < iEnter);
});

test('clickExplorerNode uses clickRevealedNode and no longer reads the explorer rows itself', () => {
  const body = bodyOf('clickExplorerNode');
  assert.ok(body.includes('clickRevealedNode('));
  assert.equal(body.includes("querySelectorAll('.theia-TreeNode')"), false);
});

test('the settings file is written with mode 0o600', () => {
  const line = source.split('\n').find(l => l.includes("join(configDir, 'settings.json')"));
  assert.ok(line, 'the settings.json write is in the source');
  assert.ok(line.includes('{ mode: 0o600 }'));
});

test('serverFailureLines is called before stopApp(app.child)', () => {
  const iLines = source.indexOf('serverFailureLines(');
  const iStop = source.indexOf('stopApp(app.child)');
  assert.ok(iLines >= 0, 'serverFailureLines( is called');
  assert.ok(iStop >= 0, 'stopApp(app.child) is called');
  assert.ok(iLines < iStop);
});

test('no console.log line holds the token, the key, the address or a serve field', () => {
  const lines = source.split('\n').filter(l => l.includes('console.log('));
  for (const line of lines) {
    for (const secret of ['engineToken', 'JAWATA_KEY', 'engineUrl', 'serve.']) {
      assert.equal(line.includes(secret), false, `console.log line holds ${secret}: ${line.trim()}`);
    }
  }
});
