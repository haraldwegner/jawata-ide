import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkJava } from './java-check.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(repoRoot, 'starter', 'check-java.mjs');
let dir;

before(() => {
  dir = fs.mkdtempSync('/tmp/jawata-ide-starter-test-');
});

after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function standJava(name, versionText) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, `#!/bin/sh\necho 'openjdk version "${versionText}" 2022-01-18' >&2\n`);
  fs.chmodSync(file, 0o755);
  return file;
}

function versionFile(name, content) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, content);
  return file;
}

test('a Java of the minimum major version gives ok, found and minimum', () => {
  const r = checkJava({
    javaCommand: standJava('java-21.sh', '21.0.1'),
    versionFile: versionFile('v-1.json', JSON.stringify({ version: '4.6.44', minimumJava: 21 })),
  });
  assert.equal(r.ok, true);
  assert.equal(r.found, 21);
  assert.equal(r.minimum, 21);
});

test('a Java below the minimum gives ok false, the found major version, and a message with the minimum and Java', () => {
  const r = checkJava({
    javaCommand: standJava('java-17.sh', '17.0.2'),
    versionFile: versionFile('v-2.json', JSON.stringify({ version: '4.6.44', minimumJava: 21 })),
  });
  assert.equal(r.ok, false);
  assert.equal(r.found, 17);
  assert.match(r.message, /21/);
  assert.match(r.message, /Java/);
});

test('a quoted 1.8 version gives found 8 and ok false, and the message contains the minimum', () => {
  const r = checkJava({
    javaCommand: standJava('java-18.sh', '1.8.0_392'),
    versionFile: versionFile('v-3.json', JSON.stringify({ version: '4.6.44', minimumJava: 21 })),
  });
  assert.equal(r.found, 8);
  assert.equal(r.ok, false);
  assert.match(r.message, /21/);
});

test('a javaCommand that does not exist gives ok false, found null, and a message with the minimum and Java', () => {
  const r = checkJava({
    javaCommand: path.join(dir, 'no-such-java'),
    versionFile: versionFile('v-4.json', JSON.stringify({ version: '4.6.44', minimumJava: 21 })),
  });
  assert.equal(r.ok, false);
  assert.equal(r.found, null);
  assert.match(r.message, /21/);
  assert.match(r.message, /Java/);
});

test('a version file without minimumJava gives ok false, minimum null, and minimum could not be read', () => {
  const r = checkJava({
    javaCommand: standJava('java-21b.sh', '21.0.1'),
    versionFile: versionFile('v-5.json', JSON.stringify({ version: '4.6.44' })),
  });
  assert.equal(r.ok, false);
  assert.equal(r.minimum, null);
  assert.match(r.message, /minimum could not be read/);
});

test('a minimumJava that is a string gives the same result as a missing one', () => {
  const r = checkJava({
    javaCommand: standJava('java-21c.sh', '21.0.1'),
    versionFile: versionFile('v-6.json', JSON.stringify({ version: '4.6.44', minimumJava: '21' })),
  });
  assert.equal(r.ok, false);
  assert.equal(r.minimum, null);
  assert.match(r.message, /minimum could not be read/);
});

test('a version file path that does not exist gives ok false and minimum could not be read', () => {
  const r = checkJava({
    javaCommand: standJava('java-21d.sh', '21.0.1'),
    versionFile: path.join(dir, 'no-such-version.json'),
  });
  assert.equal(r.ok, false);
  assert.match(r.message, /minimum could not be read/);
});

test('a version file holding no JSON gives the same result as a missing one', () => {
  const r = checkJava({
    javaCommand: standJava('java-21e.sh', '21.0.1'),
    versionFile: versionFile('v-8.json', 'not json'),
  });
  assert.equal(r.ok, false);
  assert.match(r.message, /minimum could not be read/);
});

test('the minimum is read from the version file, not copied: 25 in the file gives minimum 25 and a message with 25', () => {
  const r = checkJava({
    javaCommand: standJava('java-21f.sh', '21.0.1'),
    versionFile: versionFile('v-9.json', JSON.stringify({ version: '9.9.9', minimumJava: 25 })),
  });
  assert.equal(r.ok, false);
  assert.equal(r.minimum, 25);
  assert.match(r.message, /25/);
});

test('the CLI with a Java of 17 and a file saying 21 exits 1 and prints a message with 21', () => {
  const vf = versionFile('v-10.json', JSON.stringify({ version: '4.6.44', minimumJava: 21 }));
  const run = spawnSync(process.execPath, [cli, standJava('java-17b.sh', '17.0.2'), vf], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /21/);
});

test('the CLI with a Java of 21 exits 0 and prints a message', () => {
  const vf = versionFile('v-11.json', JSON.stringify({ version: '4.6.44', minimumJava: 21 }));
  const run = spawnSync(process.execPath, [cli, standJava('java-21g.sh', '21.0.1'), vf], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  assert.ok(run.stdout.trim().length > 0);
});
