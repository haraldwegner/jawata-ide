// The agent path guard: a test run's PATH holds only the stand-in agent folder, and no real agent program can be found on it.
// These tests make their folders under the temporary folder and remove them at their end; none reads process.env.PATH or runs a file.
import { mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, lstatSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGENT_PROGRAMS, makeStandInPath, realAgentsOnPath, assertNoRealAgent, launchEnvironment } from './agent-path.mjs';

// Runs the body with its own parent folder under the temporary folder, and removes that folder at the end.
function withParent(body) {
  const parent = mkdtempSync(join(tmpdir(), '28l-agent-path-test-'));
  try {
    body(parent);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

test('makeStandInPath makes standin-bin with six executable stand-in files', () => withParent(parent => {
  const dir = makeStandInPath(parent);
  assert.equal(dir, join(parent, 'standin-bin'));
  const names = readdirSync(dir).sort();
  assert.deepEqual(names, [...AGENT_PROGRAMS, 'ps'].sort());
  for (const name of AGENT_PROGRAMS) {
    const file = join(dir, name);
    const text = readFileSync(file, 'utf8');
    assert.ok(text.startsWith('#!/bin/sh'), `${name} does not start with the shell line`);
    assert.ok(text.includes('# jawata stand-in agent program'), `${name} lacks the stand-in line`);
    assert.ok((statSync(file).mode & 0o111) !== 0, `${name} is not executable`);
  }
}));

test('realAgentsOnPath of a PATH that holds only the stand-in folder answers an empty list', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  assert.deepEqual(realAgentsOnPath(standIn, standIn), []);
}));

test('realAgentsOnPath answers the one real cursor-agent file on a PATH beside the stand-in folder', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  const other = mkdtempSync(join(parent, 'other-'));
  writeFileSync(join(other, 'cursor-agent'), '');
  const pathText = `${other}:${standIn}`;
  assert.deepEqual(realAgentsOnPath(pathText, standIn), [join(other, 'cursor-agent')]);
}));

test('assertNoRealAgent throws with that file path in its message, and not for the stand-in folder alone', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  const other = mkdtempSync(join(parent, 'other-'));
  const real = join(other, 'cursor-agent');
  writeFileSync(real, '');
  assert.throws(() => assertNoRealAgent(`${other}:${standIn}`, standIn),
    err => err instanceof Error && err.message.includes(real));
  assert.doesNotThrow(() => assertNoRealAgent(standIn, standIn));
}));

test('launchEnvironment keeps DISPLAY, sets HOME and sets PATH to the stand-in folder alone', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  const home = mkdtempSync(join(parent, 'home-'));
  const env = launchEnvironment({ DISPLAY: ':99', PATH: '/usr/bin' }, { home, standIn });
  assert.equal(env.DISPLAY, ':99');
  assert.equal(env.HOME, home);
  assert.equal(env.PATH, standIn);
}));

test('launchEnvironment throws when the PATH folder holds a real claude file', () => withParent(parent => {
  const home = mkdtempSync(join(parent, 'home-'));
  const foreign = mkdtempSync(join(parent, 'foreign-'));
  writeFileSync(join(foreign, 'claude'), '');
  assert.throws(() => launchEnvironment({ PATH: '/usr/bin' }, { home, standIn: foreign }),
    err => err instanceof Error && err.message.includes(join(foreign, 'claude')));
}));

test('makeStandInPath holds a ps symbolic link to /usr/bin/ps or /bin/ps, and launchEnvironment answers PATH equal to the stand-in folder', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  const link = join(standIn, 'ps');
  assert.ok(lstatSync(link).isSymbolicLink(), 'ps is not a symbolic link');
  assert.ok(['/usr/bin/ps', '/bin/ps'].includes(readlinkSync(link)), `ps points to ${readlinkSync(link)}`);
  assert.ok(existsSync(link), 'ps target does not exist');
  const home = mkdtempSync(join(parent, 'home-'));
  const env = launchEnvironment({ PATH: '/usr/bin' }, { home, standIn });
  assert.equal(env.PATH, standIn);
}));

test('makeStandInPath with two missing ps candidates throws an Error whose message contains both paths', () => withParent(parent => {
  const m1 = join(parent, 'missing1', 'ps');
  const m2 = join(parent, 'missing2', 'ps');
  assert.throws(() => makeStandInPath(parent, [m1, m2]),
    err => err instanceof Error && err.message.includes(m1) && err.message.includes(m2));
}));

test('launchEnvironment throws naming an unmarked claude file written into the stand-in folder after makeStandInPath', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  const home = mkdtempSync(join(parent, 'home-'));
  const real = join(standIn, 'claude');
  writeFileSync(real, '');
  assert.throws(() => launchEnvironment({ PATH: '/usr/bin' }, { home, standIn }),
    err => err instanceof Error && err.message.includes(real));
}));
