// Tests scripts/rivals.mjs on temporary copies of the needed tree (under /tmp), never on the repository itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RIVALS = join(dirname(fileURLToPath(import.meta.url)), 'rivals.mjs');

// A copy of the tree: a root marked as an ES module, and one plugin manifest per entry of `plugins`.
function tree(javaEvents, others = {}) {
  const root = mkdtempSync(join(tmpdir(), 'rivals-test-'));
  writeFileSync(join(root, 'package.json'), '{"type":"module"}\n');
  const put = (plugin, manifest) => {
    const dir = join(root, 'plugins', plugin, 'extension');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest));
  };
  put('jawata-java', {
    name: 'jawata-java',
    contributes: { configuration: { properties: { 'jawataJava.rivalExtensions': { type: 'array', default: ['redhat.java'] } } } },
    activationEvents: javaEvents,
  });
  for (const [plugin, events] of Object.entries(others)) {
    put(plugin, { name: plugin, activationEvents: events });
  }
  return root;
}

// Runs the script in the copy and asserts it exits 0; answers its console output.
function runRivals(root) {
  const run = spawnSync(process.execPath, [RIVALS], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  return run.stdout;
}

// The two outputs of the script: the pinned module (imported) and the generated JSON (read).
async function outputsOf(root) {
  const pinned = await import(pathToFileURL(join(root, 'packages/jawata-ide-java/src/common/pinned-lists.js')).href);
  const generated = JSON.parse(readFileSync(join(root, 'generated/rival-extensions.json'), 'utf8'));
  return { rivals: pinned.RIVAL_EXTENSIONS, languages: pinned.LANGUAGE_IDS, generated };
}

test('a manifest that activates on java yields java in LANGUAGE_IDS and redhat.java as the rival', async () => {
  const root = tree(['onLanguage:java']);
  const out = runRivals(root);
  assert.match(out, /^RIVALS ok/);
  const { rivals, languages } = await outputsOf(root);
  assert.ok(languages.includes('java'), JSON.stringify(languages));
  assert.deepEqual(rivals, ['redhat.java']);
});

test('without the onLanguage:java activation the languages hold no java (control)', async () => {
  const root = tree(['onCommand:jawata.start']);
  runRivals(root);
  const { languages } = await outputsOf(root);
  assert.ok(!languages.includes('java'), JSON.stringify(languages));
});

test('LANGUAGE_IDS is sorted and holds each id once when two manifests name the same id', async () => {
  const root = tree(['onLanguage:java', 'onLanguage:python'], { other: ['onLanguage:python', 'onLanguage:java'] });
  runRivals(root);
  const { languages } = await outputsOf(root);
  assert.deepEqual(languages, ['java', 'python']);
});

test('the generated rival list and the pinned RIVAL_EXTENSIONS hold the same rivals', async () => {
  const root = tree(['onLanguage:java']);
  runRivals(root);
  const { rivals, generated } = await outputsOf(root);
  assert.deepEqual(rivals, generated);
});
