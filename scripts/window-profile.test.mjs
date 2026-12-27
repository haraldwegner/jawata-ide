// The window driver makes a new profile folder and a new HOME folder for every run, and removes both when the run ends.
// These tests hold the folders' names, their emptiness, the leftover profile of an old run, and the removal.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';

// Runs the body with its own parent folder under the temporary folder, and removes that folder at the end.
function withParent(body) {
  const parent = mkdtempSync(join(tmpdir(), '28l-window-profile-test-'));
  try {
    body(parent);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

test('two runs get four different empty folders directly under the parent, named by their kind', () => withParent(parent => {
  const first = makeRunFolders(parent);
  const second = makeRunFolders(parent);
  const all = [first.profile, first.home, second.profile, second.home];
  assert.equal(new Set(all).size, 4, 'two runs did not get four different folders');
  for (const folder of all) {
    assert.ok(existsSync(folder), `${folder} does not exist`);
    assert.equal(readdirSync(folder).length, 0, `${folder} is not empty`);
    assert.equal(dirname(folder), parent, `${folder} does not lie directly under the parent`);
  }
  assert.ok(basename(first.profile).startsWith('28l-ide-window-profile-'), 'a profile folder lacks the profile prefix');
  assert.ok(basename(second.profile).startsWith('28l-ide-window-profile-'), 'a profile folder lacks the profile prefix');
  assert.ok(basename(first.home).startsWith('28l-ide-window-run-home-'), 'a home folder lacks the home prefix');
  assert.ok(basename(second.home).startsWith('28l-ide-window-run-home-'), 'a home folder lacks the home prefix');
}));

test('a leftover profile folder of an old run is not reused: its file stays and the new profile holds no Local Storage', () => withParent(parent => {
  const leftover = join(parent, '28l-ide-window-profile');
  mkdirSync(join(leftover, 'Local Storage', 'leveldb'), { recursive: true });
  const file = join(leftover, 'Local Storage', 'leveldb', '000004.log');
  writeFileSync(file, 'old search text');
  const folders = makeRunFolders(parent);
  assert.notEqual(folders.profile, leftover, 'the leftover profile folder was returned for the new run');
  assert.equal(readFileSync(file, 'utf8'), 'old search text', 'the leftover file changed');
  assert.equal(existsSync(join(folders.profile, 'Local Storage')), false, 'the new profile holds a Local Storage folder');
}));

test('removing a run removes both its folders with the files inside, and a second removal does not throw', () => withParent(parent => {
  const folders = makeRunFolders(parent);
  writeFileSync(join(folders.profile, 'Preferences'), '{}');
  writeFileSync(join(folders.home, 'app.log'), 'line');
  removeRunFolders(folders);
  assert.equal(existsSync(folders.profile), false, 'the profile folder is still there');
  assert.equal(existsSync(folders.home), false, 'the home folder is still there');
  assert.doesNotThrow(() => removeRunFolders(folders), 'a second removal threw');
}));

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Records when a child process has ended, and with which signal.
function trackEnd(child) {
  const ended = { done: false, signal: null };
  child.on('exit', (code, signal) => {
    ended.done = true;
    ended.signal = signal;
  });
  return ended;
}

// Waits until the child has printed its first line, so its signal handlers are set before the test signals it.
function waitForReady(child) {
  return new Promise(resolve => child.stdout.once('data', resolve));
}

test('removing a run while another process keeps writing into its profile folder does not throw, and removes both folders', async () => {
  const parent = mkdtempSync(join(tmpdir(), '28l-window-profile-test-'));
  let writer = null;
  try {
    const folders = makeRunFolders(parent);
    for (let i = 0; i < 300; i++) writeFileSync(join(folders.profile, `seed-${i}`), 'x');
    writer = spawn(process.execPath, ['-e', "const fs=require('fs');const d=process.argv[1];const t=setInterval(()=>{try{fs.writeFileSync(d+'/w'+Date.now()+'-'+Math.random(),'x')}catch(e){}},5);setTimeout(()=>{clearInterval(t);process.exit(0)},1500);", folders.profile]);
    const writerEnded = trackEnd(writer);
    await delay(200);
    assert.doesNotThrow(() => removeRunFolders(folders), 'the removal threw while the folder was being written');
    while (!writerEnded.done) await delay(50);
    assert.equal(existsSync(folders.profile), false, 'the profile folder is still there');
    assert.equal(existsSync(folders.home), false, 'the home folder is still there');
  } finally {
    if (writer !== null) writer.kill('SIGKILL');
    rmSync(parent, { recursive: true, force: true });
  }
});

test('stopApp on a child that ends on SIGTERM answers true, the child has ended, and it took less than termMs', async () => {
  const child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)']);
  const ended = trackEnd(child);
  try {
    const started = Date.now();
    const answer = await stopApp(child, () => ended.done, { termMs: 10000 });
    assert.equal(answer, true, 'stopApp did not answer true');
    assert.equal(ended.done, true, 'the child has not ended');
    assert.ok(Date.now() - started < 10000, 'stopApp took the whole termMs');
  } finally {
    child.kill('SIGKILL');
  }
});

test('stopApp on a child that ignores SIGTERM answers true after the child ended by SIGKILL', async () => {
  const child = spawn(process.execPath, ['-e', "process.on('SIGTERM',()=>{});console.log('ready');setInterval(()=>{},1000)"]);
  const ended = trackEnd(child);
  try {
    await waitForReady(child);
    const answer = await stopApp(child, () => ended.done, { termMs: 300, killMs: 3000 });
    assert.equal(answer, true, 'stopApp did not answer true');
    assert.equal(ended.done, true, 'the child has not ended');
    assert.equal(ended.signal, 'SIGKILL', 'the child did not end by SIGKILL');
  } finally {
    child.kill('SIGKILL');
  }
});

test('stopApp when hasEnded already answers true does not signal the child and answers true', async () => {
  const child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)']);
  const ended = trackEnd(child);
  try {
    const answer = await stopApp(child, () => true);
    assert.equal(answer, true, 'stopApp did not answer true');
    await delay(300);
    assert.equal(ended.done, false, 'stopApp signalled a child that had already ended');
  } finally {
    child.kill('SIGKILL');
  }
});

test('stopApp on a child that cannot be ended within termMs and killMs answers false', async () => {
  const child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)']);
  try {
    const answer = await stopApp(child, () => false, { termMs: 200, killMs: 200 });
    assert.equal(answer, false, 'stopApp answered true for a child that never ended');
  } finally {
    child.kill('SIGKILL');
  }
});

// Stand-in programs for the leftover tests: one exits at once, one waits, one ignores SIGTERM and waits. Each gets the profile argument.
function writeStandIns(dir) {
  const exit = join(dir, 'exit.mjs');
  const wait = join(dir, 'wait.mjs');
  const ignore = join(dir, 'ignore.mjs');
  writeFileSync(exit, 'process.exit(0);\n');
  writeFileSync(wait, 'setInterval(() => {}, 1000);\n');
  writeFileSync(ignore, "process.on('SIGTERM', () => {});\nsetInterval(() => {}, 1000);\n");
  return { exit, wait, ignore };
}

// A child that has already ended, started with the given arguments after its script.
async function endedChild(script, args) {
  const child = spawn(process.execPath, [script, ...args], { stdio: 'ignore' });
  await once(child, 'exit');
  return child;
}

test('stopApp after its child has ended also ends the process that carries the same profile argument, and answers true', async () => {
  const dir = mkdtempSync(join(tmpdir(), '28l-window-profile-stand-'));
  const profile = join(dir, 'profile');
  mkdirSync(profile);
  const scripts = writeStandIns(dir);
  let leftoverExited = false;
  const leftover = spawn(process.execPath, [scripts.wait, `--user-data-dir=${profile}`], { stdio: 'ignore' });
  leftover.on('exit', () => { leftoverExited = true; });
  try {
    const ended = await endedChild(scripts.exit, [`--user-data-dir=${profile}`]);
    const answer = await stopApp(ended);
    assert.equal(answer, true, 'stopApp did not answer true');
    assert.equal(leftoverExited, true, 'the process with the same profile argument is still running');
  } finally {
    leftover.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  }
});

test('stopApp leaves alone a process whose profile argument is another folder', async () => {
  const dir = mkdtempSync(join(tmpdir(), '28l-window-profile-stand-'));
  const profile = join(dir, 'profile');
  const other = join(dir, 'other');
  mkdirSync(profile);
  mkdirSync(other);
  const scripts = writeStandIns(dir);
  const unrelated = spawn(process.execPath, [scripts.wait, `--user-data-dir=${other}`], { stdio: 'ignore' });
  try {
    const ended = await endedChild(scripts.exit, [`--user-data-dir=${profile}`]);
    await stopApp(ended);
    assert.equal(unrelated.exitCode, null, 'a process of another profile was ended');
    assert.equal(unrelated.signalCode, null, 'a process of another profile was signalled');
  } finally {
    unrelated.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  }
});

test('stopApp on a child that has no profile argument scans nothing and answers true when the child has ended', async () => {
  const dir = mkdtempSync(join(tmpdir(), '28l-window-profile-stand-'));
  const profile = join(dir, 'profile');
  mkdirSync(profile);
  const scripts = writeStandIns(dir);
  const bystander = spawn(process.execPath, [scripts.wait, `--user-data-dir=${profile}`], { stdio: 'ignore' });
  try {
    const ended = await endedChild(scripts.exit, []);
    const answer = await stopApp(ended);
    assert.equal(answer, true, 'stopApp did not answer true');
    assert.equal(bystander.signalCode, null, 'stopApp signalled a process of a child with no profile argument');
  } finally {
    bystander.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  }
});

test('stopApp ends a leftover process that ignores SIGTERM with SIGKILL', async () => {
  const dir = mkdtempSync(join(tmpdir(), '28l-window-profile-stand-'));
  const profile = join(dir, 'profile');
  mkdirSync(profile);
  const scripts = writeStandIns(dir);
  let leftoverSignal = null;
  let leftoverExited = false;
  const leftover = spawn(process.execPath, [scripts.ignore, `--user-data-dir=${profile}`], { stdio: 'ignore' });
  leftover.on('exit', (code, signal) => { leftoverExited = true; leftoverSignal = signal; });
  try {
    const ended = await endedChild(scripts.exit, [`--user-data-dir=${profile}`]);
    const answer = await stopApp(ended, undefined, { termMs: 200, killMs: 3000 });
    assert.equal(answer, true, 'stopApp did not answer true');
    assert.equal(leftoverExited, true, 'the leftover process that ignores SIGTERM is still running');
    assert.equal(leftoverSignal, 'SIGKILL', 'the leftover process was not ended by SIGKILL');
  } finally {
    leftover.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  }
});
