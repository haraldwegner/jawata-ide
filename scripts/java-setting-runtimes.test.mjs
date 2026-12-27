// Tests of the runtimes reading (scripts/java-setting-runtimes.mjs), run with node --test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  runtimeEntriesOf,
  runtimesReading,
  engineUseReading,
  runRuntimesSetting,
} from './java-setting-runtimes.mjs';

const OK_PREFIX = 'READ java-setting-runtimes: ok';

/**
 * A folder that looks like a JDK home: it holds bin/java.
 *
 * @returns {string} the folder
 */
function fakeJavaHome() {
  const home = mkdtempSync(join(tmpdir(), 'jdk-'));
  mkdirSync(join(home, 'bin'));
  writeFileSync(join(home, 'bin', 'java'), '');
  return home;
}

test('runtimeEntriesOf reads the flat key, the nested key, and gives [] for absent or broken text', () => {
  const entry = { name: 'JavaSE-21', path: '/jdk', default: true };
  assert.deepEqual(runtimeEntriesOf(JSON.stringify({ 'jawataJava.runtimes': [entry] })), [entry]);
  assert.deepEqual(runtimeEntriesOf(JSON.stringify({ jawataJava: { runtimes: [entry] } })), [entry]);
  assert.deepEqual(runtimeEntriesOf(JSON.stringify({ 'other.key': 1 })), []);
  assert.deepEqual(runtimeEntriesOf('not json at all'), []);
});

test('runtimesReading gives the ok line when an entry has a name and a path that holds bin/java', () => {
  const line = runtimesReading({
    entries: [{ name: 'JavaSE-21', path: '/jdk' }],
    javaHomeExists: () => true,
  });
  assert.ok(line.startsWith(OK_PREFIX), line);
  assert.match(line, /1 runtime\(s\) in the settings, JavaSE-21 -> \/jdk$/);
});

test('runtimesReading gives the FAIL line for an empty list', () => {
  const line = runtimesReading({ entries: [], javaHomeExists: () => true });
  assert.equal(
    line,
    'READ java-setting-runtimes: FAIL no entry in jawataJava.runtimes: select java-cmd-add-runtime in the same run',
  );
});

test('runtimesReading gives the FAIL line for an entry with no name or no path', () => {
  const line = runtimesReading({
    entries: [{ name: 'JavaSE-21', path: '' }],
    javaHomeExists: () => true,
  });
  assert.equal(line, 'READ java-setting-runtimes: FAIL the entry JavaSE-21 has no name or no path');
});

test('runtimesReading gives the FAIL line for a path that holds no bin/java', () => {
  const line = runtimesReading({
    entries: [{ name: 'JavaSE-21', path: '/nowhere' }],
    javaHomeExists: () => false,
  });
  assert.equal(line, 'READ java-setting-runtimes: FAIL the path /nowhere holds no bin/java');
});

test('runtimesReading cuts a long reason to 160 characters', () => {
  const long = '/x'.repeat(200);
  const line = runtimesReading({
    entries: [{ name: 'JavaSE-21', path: long }],
    javaHomeExists: () => false,
  });
  const reason = line.slice('READ java-setting-runtimes: FAIL '.length);
  assert.ok(reason.length <= 160, `reason has ${reason.length} characters`);
});

test('engineUseReading says not seen when the log holds no runtimes line, which the engine never writes', () => {
  assert.equal(
    engineUseReading({ logText: '' }),
    'READ java-setting-runtimes: engine use not seen',
  );
  assert.equal(
    engineUseReading({ logText: 'some unrelated engine line\nanother line' }),
    'READ java-setting-runtimes: engine use not seen',
  );
});

test('runRuntimesSetting picture comes before the first say, two lines are said, and the first is ok', async () => {
  const javaHome = fakeJavaHome();
  const home = mkdtempSync(join(tmpdir(), 'home-'));
  mkdirSync(join(home, '.theia'));
  writeFileSync(
    join(home, '.theia', 'settings.json'),
    JSON.stringify({ 'jawataJava.runtimes': [{ name: 'JavaSE-21', path: javaHome, default: true }] }),
  );
  const shots = mkdtempSync(join(tmpdir(), 'shots-'));
  const order = [];
  const said = [];
  const result = await runRuntimesSetting({
    page: {},
    say: (line) => { order.push('say'); said.push(line); },
    picture: async () => { order.push('picture'); },
    sleep: async () => {},
    wait: async () => {},
    projectFolder: join(tmpdir(), 'project-unused'),
    javaCommand: 'java',
    shotsFolder: shots,
    homeFolder: home,
    scratchFolder: tmpdir(),
  });
  assert.equal(result, true);
  assert.equal(said.length, 2, JSON.stringify(said));
  assert.ok(said[0].startsWith(OK_PREFIX), said[0]);
  assert.equal(said[1], 'READ java-setting-runtimes: engine use not seen');
  assert.equal(order[0], 'picture');
});

test('runRuntimesSetting gives the FAIL line and returns false when the settings file is missing', async () => {
  const home = mkdtempSync(join(tmpdir(), 'home-none-'));
  const shots = mkdtempSync(join(tmpdir(), 'shots-none-'));
  const said = [];
  const result = await runRuntimesSetting({
    page: {},
    say: (line) => { said.push(line); },
    picture: async () => {},
    sleep: async () => {},
    wait: async () => {},
    projectFolder: join(tmpdir(), 'project-unused'),
    javaCommand: 'java',
    shotsFolder: shots,
    homeFolder: home,
    scratchFolder: tmpdir(),
  });
  assert.equal(result, false);
  assert.ok(said[0].startsWith('READ java-setting-runtimes: FAIL'), said[0]);
});

test('the module imports only node built-ins or its reads helper, and names no serve, engineToken or JAWATA_KEY', () => {
  const text = readFileSync(new URL('./java-setting-runtimes.mjs', import.meta.url), 'utf8');
  const imports = [...text.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
  for (const spec of imports) {
    assert.ok(spec.startsWith('node:') || spec === './java-commands-reads.mjs', `import ${spec}`);
  }
  assert.doesNotMatch(text, /serve|engineToken|JAWATA_KEY/);
});
