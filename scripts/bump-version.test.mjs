// The product version is written into package.json by one bump step: a valid version replaces the version line, and anything else is refused.
// These tests work on copies of package.json in their own temporary folders, and never write the repository's own package.json.
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bumpVersion } from './bump-version.mjs';

const REPOSITORY = fileURLToPath(new URL('..', import.meta.url));
const REAL_PACKAGE_JSON = join(REPOSITORY, 'package.json');

// Runs the body with a copy of the real package.json in its own folder, and removes that folder at the end.
function withCopy(body) {
  const folder = mkdtempSync(join(tmpdir(), '28l-bump-version-test-'));
  const copy = join(folder, 'package.json');
  copyFileSync(REAL_PACKAGE_JSON, copy);
  try {
    body(copy);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

test('a bump writes the version and changes no other byte of the copy', () => withCopy(copy => {
  const original = readFileSync(copy, 'utf8');
  bumpVersion(copy, '1.2.3');
  const after = readFileSync(copy, 'utf8');
  assert.equal(JSON.parse(after).version, '1.2.3');
  assert.equal(after, original.replace(/^  "version": "[^"]*",$/m, '  "version": "1.2.3",'), 'a byte other than the version value changed');
}));

test('a second bump of the same copy reads the new version', () => withCopy(copy => {
  bumpVersion(copy, '1.2.3');
  bumpVersion(copy, '10.20.30');
  assert.equal(JSON.parse(readFileSync(copy, 'utf8')).version, '10.20.30');
}));

test('a version that is not three groups of digits is refused and the copy is unchanged', () => withCopy(copy => {
  for (const bad of ['1.2', 'v1.2.3', '1.2.3-rc.1', '', '1.2.x']) {
    const before = readFileSync(copy, 'utf8');
    assert.throws(() => bumpVersion(copy, bad), (error) => error instanceof Error && error.message.includes(bad), `"${bad}" was not refused with an Error naming it`);
    assert.equal(readFileSync(copy, 'utf8'), before, `the copy changed after "${bad}" was refused`);
  }
}));

test('the command line writes a valid version, and refuses an invalid one with a non-zero exit code and no change', () => withCopy(copy => {
  const node = process.execPath;
  const good = spawnSync(node, ['scripts/bump-version.mjs', '2.0.0', copy], { cwd: REPOSITORY, encoding: 'utf8' });
  assert.equal(good.status, 0, `a valid bump exited ${good.status}: ${good.stderr}`);
  assert.equal(JSON.parse(readFileSync(copy, 'utf8')).version, '2.0.0');
  const before = readFileSync(copy, 'utf8');
  const bad = spawnSync(node, ['scripts/bump-version.mjs', '2.0', copy], { cwd: REPOSITORY, encoding: 'utf8' });
  assert.notEqual(bad.status, 0, 'an invalid version exited 0');
  assert.equal(readFileSync(copy, 'utf8'), before, 'the copy changed after an invalid version');
}));
