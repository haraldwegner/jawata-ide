// The agent path guard: a test run's PATH holds only the stand-in agent folder, and no real agent program can be found on it.
// These tests make their folders under the temporary folder and remove them at their end; none reads process.env.PATH or runs a file.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGENT_PROGRAMS, SYSTEM_DIRS, makeStandInPath, realAgentsOnPath, assertNoRealAgent, launchEnvironment, searchPath } from './agent-path.mjs';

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
  assert.deepEqual(names, [...AGENT_PROGRAMS].sort());
  for (const name of names) {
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

test('launchEnvironment keeps DISPLAY, sets HOME and sets PATH to the stand-in folder then the given system folders and nothing else', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  const home = mkdtempSync(join(parent, 'home-'));
  const system = mkdtempSync(join(parent, 'system-'));
  const env = launchEnvironment({ DISPLAY: ':99', PATH: '/usr/bin' }, { home, standIn, systemDirs: [system] });
  assert.equal(env.DISPLAY, ':99');
  assert.equal(env.HOME, home);
  assert.equal(env.PATH, `${standIn}:${system}`);
}));

test('launchEnvironment throws when the PATH folder holds a real claude file', () => withParent(parent => {
  const home = mkdtempSync(join(parent, 'home-'));
  const foreign = mkdtempSync(join(parent, 'foreign-'));
  writeFileSync(join(foreign, 'claude'), '');
  assert.throws(() => launchEnvironment({ PATH: '/usr/bin' }, { home, standIn: foreign }),
    err => err instanceof Error && err.message.includes(join(foreign, 'claude')));
}));

test('SYSTEM_DIRS is /usr/bin then /bin', () => {
  assert.deepEqual(SYSTEM_DIRS, ['/usr/bin', '/bin']);
});

test('searchPath of a stand-in folder is the folder, then /usr/bin and /bin, joined by colons', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  assert.equal(searchPath(standIn), `${standIn}:/usr/bin:/bin`);
}));

test('searchPath with two given system folders is the stand-in folder, then those two, and nothing else', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  const a = mkdtempSync(join(parent, 'a-'));
  const b = mkdtempSync(join(parent, 'b-'));
  assert.equal(searchPath(standIn, [a, b]), `${standIn}:${a}:${b}`);
}));

test('launchEnvironment throws naming the claude file of a given system folder, which the guard now scans', () => withParent(parent => {
  const standIn = makeStandInPath(parent);
  const home = mkdtempSync(join(parent, 'home-'));
  const system = mkdtempSync(join(parent, 'system-'));
  writeFileSync(join(system, 'claude'), '');
  assert.throws(() => launchEnvironment({ PATH: '/usr/bin' }, { home, standIn, systemDirs: [system] }),
    err => err instanceof Error && err.message.includes(join(system, 'claude')));
}));

test('launchEnvironment with a given system folder holding only stand-in files passes and answers PATH of the two folders', () => withParent(parent => {
  const parentA = mkdtempSync(join(parent, 'pa-'));
  const parentB = mkdtempSync(join(parent, 'pb-'));
  const standIn = makeStandInPath(parentA);
  const system = makeStandInPath(parentB);
  const home = mkdtempSync(join(parent, 'home-'));
  const env = launchEnvironment({ PATH: '/usr/bin' }, { home, standIn, systemDirs: [system] });
  assert.equal(env.PATH, `${standIn}:${system}`);
  assert.equal(env.PATH.split(':').length, 2);
}));
