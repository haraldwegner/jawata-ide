// The toast and symbol readers of the Java commands check: the engine's symbol objects, the new toast lines, and waiting for a new toast.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { symbolsReading, newToastLines, waitForNewToast } from './java-commands-reads.mjs';

test('symbolsReading is ok when the symbol objects hold the class by name', () => {
  const line = symbolsReading({ short: 'import-project', symbols: [{ name: 'Third', kind: 5 }], className: 'Third', why: 'workspace/symbol' });
  assert.match(line, /ok/);
  assert.doesNotMatch(line, /FAIL/);
});

test('symbolsReading still accepts an array of plain strings that holds the class', () => {
  const line = symbolsReading({ short: 'import-project', symbols: ['Third'], className: 'Third', why: 'workspace/symbol' });
  assert.match(line, /ok/);
});

test('symbolsReading fails listing the names when no symbol is the class, never [object Object]', () => {
  const line = symbolsReading({
    short: 'import-project',
    symbols: [{ name: 'Other', kind: 5 }, { name: 'Third2', kind: 5 }],
    className: 'Third',
    why: 'workspace/symbol',
  });
  assert.match(line, /FAIL/);
  assert.match(line, /Other, Third2/);
  assert.doesNotMatch(line, /\[object Object\]/);
});

test('symbolsReading lists an object without a name as ?', () => {
  const line = symbolsReading({ short: 'import-project', symbols: [{ kind: 5 }], className: 'Third', why: 'workspace/symbol' });
  assert.match(line, /FAIL/);
  assert.match(line, /\?/);
});

test('symbolsReading reads no engine answer when the symbols are undefined', () => {
  const line = symbolsReading({ short: 'import-project', symbols: undefined, className: 'Third', why: 'workspace/symbol' });
  assert.match(line, /no engine answer/);
});

test('newToastLines lists the toast lines of after that before does not hold, each before line cancelling one equal line', () => {
  const before = 'jawata Java: Added JavaSE-21: /x\nsomething else';
  const after = 'jawata Java: Added JavaSE-21: /x\njawata Java: Added JavaSE-21: /x\njawata Java: Source path set\nsomething else';
  const lines = newToastLines({ before, after });
  assert.deepEqual(lines, ['jawata Java: Added JavaSE-21: /x', 'jawata Java: Source path set']);
});

test('newToastLines ignores lines that do not start with the toast prefix', () => {
  const lines = newToastLines({ before: '', after: 'Error: jawata Java: nope\n  jawata Java: yes  \nplain' });
  assert.deepEqual(lines, ['jawata Java: yes']);
});

test('waitForNewToast answers the new toast with one read and no sleep when the first read has one', async () => {
  const reads = [];
  const sleeps = [];
  const answer = await waitForNewToast({
    read: async () => { reads.push(1); return 'jawata Java: Done'; },
    before: '',
    sleep: async ms => { sleeps.push(ms); },
    pollMs: 100,
    limitMs: 1000,
    now: () => 0,
  });
  assert.equal(answer, 'jawata Java: Done');
  assert.equal(reads.length, 1);
  assert.equal(sleeps.length, 0);
});

test('waitForNewToast answers at the third read after sleeping twice with pollMs', async () => {
  const pages = ['', '', 'jawata Java: Late'];
  const sleeps = [];
  let clock = 0;
  const answer = await waitForNewToast({
    read: async () => pages.shift() ?? '',
    before: '',
    sleep: async ms => { sleeps.push(ms); clock += ms; },
    pollMs: 100,
    limitMs: 1000,
    now: () => clock,
  });
  assert.equal(answer, 'jawata Java: Late');
  assert.deepEqual(sleeps, [100, 100]);
});

test('waitForNewToast answers the empty string after at least two reads when no toast appears before limitMs', async () => {
  let reads = 0;
  let clock = 0;
  const answer = await waitForNewToast({
    read: async () => { reads += 1; return ''; },
    before: '',
    sleep: async ms => { clock += ms; },
    pollMs: 100,
    limitMs: 300,
    now: () => clock,
  });
  assert.equal(answer, '');
  assert.ok(reads >= 2, `reads ${reads}`);
});

test('waitForNewToast reads at least once when limitMs is 0', async () => {
  let reads = 0;
  const answer = await waitForNewToast({
    read: async () => { reads += 1; return ''; },
    before: '',
    sleep: async () => {},
    pollMs: 100,
    limitMs: 0,
    now: () => 0,
  });
  assert.equal(answer, '');
  assert.ok(reads >= 1, `reads ${reads}`);
});
