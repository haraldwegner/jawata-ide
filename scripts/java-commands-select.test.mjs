// Tests for scripts/java-commands-select.mjs: the --only argument of the Java command window check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_READ_NAMES, dapPrerequisitesOf, parseOnly, prerequisitesOf } from './java-commands-select.mjs';
import { JAVA_COMMAND_SHORTS } from './java-commands-reads.mjs';

// A java-dap-* reading needs add-source-path driven first, once, unless the selection names it or the selection is null.
test('a java-dap-* name alone gives the add-source-path prerequisite', () => {
  assert.deepEqual(dapPrerequisitesOf(['java-dap-pause']), ['add-source-path']);
});

test('two java-dap-* names give the add-source-path prerequisite once, not twice', () => {
  assert.deepEqual(dapPrerequisitesOf(['java-dap-pause', 'java-dap-terminate']), ['add-source-path']);
});

test('a selection that names java-cmd-add-source-path gives no dap prerequisite', () => {
  assert.deepEqual(dapPrerequisitesOf(['java-dap-pause', 'java-cmd-add-source-path']), []);
});

test('a full run (selected null) gives no dap prerequisite', () => {
  assert.deepEqual(dapPrerequisitesOf(null), []);
});

test('a selection with no java-dap-* name gives no dap prerequisite', () => {
  assert.deepEqual(dapPrerequisitesOf(['java-cmd-compile', 'java-setting-runtimes']), []);
});

test('each of the six java-dap-* names alone gives the add-source-path prerequisite', () => {
  const dapNames = ALL_READ_NAMES.filter((name) => name.startsWith('java-dap-'));
  assert.equal(dapNames.length, 6);
  for (const name of dapNames) {
    assert.deepEqual(dapPrerequisitesOf([name]), ['add-source-path'], name);
  }
});

test('no argument gives selected null', () => {
  assert.deepEqual(parseOnly([]), { ok: true, selected: null });
});

test('--only=java-cmd-compile gives exactly that name', () => {
  assert.deepEqual(parseOnly(['--only=java-cmd-compile']), { ok: true, selected: ['java-cmd-compile'] });
});

test('two names come back in ALL_READ_NAMES order, compile first', () => {
  assert.deepEqual(parseOnly(['--only=java-dap-pause,java-cmd-compile']), {
    ok: true,
    selected: ['java-cmd-compile', 'java-dap-pause'],
  });
});

test('duplicates are kept once', () => {
  assert.deepEqual(parseOnly(['--only=java-cmd-compile,java-cmd-compile']), { ok: true, selected: ['java-cmd-compile'] });
});

test('spaces around a name are ignored', () => {
  assert.deepEqual(parseOnly(['--only= java-cmd-compile , java-dap-pause ']), {
    ok: true,
    selected: ['java-cmd-compile', 'java-dap-pause'],
  });
});

test('an unknown name gives ok false with the unknown name message', () => {
  assert.deepEqual(parseOnly(['--only=java-cmd-nothing']), { ok: false, message: 'unknown name java-cmd-nothing' });
});

test('an empty value gives the empty-value message', () => {
  assert.deepEqual(parseOnly(['--only=']), { ok: false, message: '--only needs at least one READ name' });
});

test('the three new settings names are accepted', () => {
  const names = ['java-setting-formatter-profile', 'java-setting-annotation-processing', 'java-setting-runtimes'];
  assert.deepEqual(parseOnly([`--only=${names.join(',')}`]), {
    ok: true,
    selected: ['java-setting-formatter-profile', 'java-setting-annotation-processing', 'java-setting-runtimes'],
  });
});

test('the three old settings names give unknown name', () => {
  for (const name of ['jawata.formatter.profile', 'jawata.annotation.processing', 'jawataJava.runtimes']) {
    assert.deepEqual(parseOnly([`--only=${name}`]), { ok: false, message: `unknown name ${name}` });
  }
});

test('ALL_READ_NAMES has 22 entries and its java-cmd part equals JAVA_COMMAND_SHORTS prefixed with java-cmd-, then the snippets name', () => {
  assert.equal(ALL_READ_NAMES.length, 22);
  const cmd = ALL_READ_NAMES.filter((name) => name.startsWith('java-cmd-'));
  assert.deepEqual(cmd, [...JAVA_COMMAND_SHORTS.map((entry) => `java-cmd-${entry.short}`), 'java-cmd-snippets']);
  assert.equal(cmd.length, 13);
});

// (c) the java-dap- entries follow the print order of the debug requests, with terminate last: it ends the session the others need.
test('the java-dap- entries of ALL_READ_NAMES are attach, pause, restart, exception-breakpoints, function-breakpoints, terminate, terminate last', () => {
  const dap = ALL_READ_NAMES.filter((name) => name.startsWith('java-dap-'));
  assert.deepEqual(dap, [
    'java-dap-attach',
    'java-dap-pause',
    'java-dap-restart',
    'java-dap-exception-breakpoints',
    'java-dap-function-breakpoints',
    'java-dap-terminate',
  ]);
  assert.equal(dap[dap.length - 1], 'java-dap-terminate');
});

// A reading that needs another reading driven first (list-source-paths and remove-source-path need add-source-path), and the
// selection that leaves that prerequisite out of the run.
test('list-source-paths selected alone needs add-source-path first', () => {
  assert.deepEqual(prerequisitesOf('list-source-paths', ['java-cmd-list-source-paths']), ['add-source-path']);
});

test('list-source-paths with add-source-path also selected needs nothing more', () => {
  assert.deepEqual(prerequisitesOf('list-source-paths', ['java-cmd-list-source-paths', 'java-cmd-add-source-path']), []);
});

test('remove-source-path selected alone needs add-source-path first', () => {
  assert.deepEqual(prerequisitesOf('remove-source-path', ['java-cmd-remove-source-path']), ['add-source-path']);
});

test('compile has no prerequisite and needs nothing', () => {
  assert.deepEqual(prerequisitesOf('compile', ['java-cmd-compile']), []);
});

test('everything runs when nothing is selected, so no prerequisite is driven separately', () => {
  assert.deepEqual(prerequisitesOf('list-source-paths', null), []);
});
