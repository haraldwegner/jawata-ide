// Tests for the waiting and process-tree helpers of the Java window check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pollUntil, descendantPids, bridgePidsOf, pollPastedText } from './java-commands-wait.mjs';

// A fake clock that advances by the poll interval at each sleep, and a sleep that records its interval.
function fakeTime() {
  const sleeps = [];
  let now = 0;
  return {
    sleeps,
    sleep: async ms => { sleeps.push(ms); now += ms; },
    now: () => now,
  };
}

// A read that answers the scripted values in order, repeating the last one, and counts its calls.
function scriptedRead(values) {
  let i = 0;
  const read = async () => {
    read.calls += 1;
    const value = values[Math.min(i, values.length - 1)];
    i += 1;
    return value;
  };
  read.calls = 0;
  return read;
}

test('pollUntil answers at once when the first value is accepted', async () => {
  const time = fakeTime();
  const read = scriptedRead(['ready']);
  const result = await pollUntil({
    read, accept: v => v === 'ready', sleep: time.sleep, pollMs: 10, limitMs: 1000, now: time.now,
  });
  assert.deepEqual(result, { value: 'ready', ok: true });
  assert.equal(read.calls, 1);
  assert.deepEqual(time.sleeps, []);
});

test('pollUntil answers ok at the third read after two sleeps of pollMs', async () => {
  const time = fakeTime();
  const read = scriptedRead(['a', 'b', 'ready']);
  const result = await pollUntil({
    read, accept: v => v === 'ready', sleep: time.sleep, pollMs: 10, limitMs: 1000, now: time.now,
  });
  assert.deepEqual(result, { value: 'ready', ok: true });
  assert.equal(read.calls, 3);
  assert.deepEqual(time.sleeps, [10, 10]);
});

test('pollUntil answers not ok with the last value read after at least two reads', async () => {
  const time = fakeTime();
  const read = scriptedRead(['a', 'b']);
  const result = await pollUntil({
    read, accept: () => false, sleep: time.sleep, pollMs: 10, limitMs: 30, now: time.now,
  });
  assert.deepEqual(result, { value: 'b', ok: false });
  assert.ok(read.calls >= 2, `expected at least two reads, got ${read.calls}`);
});

test('pollUntil reads at least once when limitMs is 0', async () => {
  const time = fakeTime();
  const read = scriptedRead(['only']);
  const result = await pollUntil({
    read, accept: () => false, sleep: time.sleep, pollMs: 10, limitMs: 0, now: time.now,
  });
  assert.deepEqual(result, { value: 'only', ok: false });
  assert.ok(read.calls >= 1, `expected at least one read, got ${read.calls}`);
});

test('descendantPids answers every descendant of the root with its pid and args, and not the root or outsiders', () => {
  const listing = [
    '500 1 app',
    '501 500 child one',
    '502 501 grandchild with spaces',
    '503 1 outside',
    '504 503 outside child',
    'bad line',
    '700 701 cycle a',
    '701 700 cycle b',
  ].join('\n');
  const found = descendantPids(listing, 500).slice().sort((a, b) => a.pid - b.pid);
  assert.deepEqual(found, [
    { pid: 501, args: 'child one' },
    { pid: 502, args: 'grandchild with spaces' },
  ]);
  assert.ok(found.every(p => typeof p.pid === 'number'));
});

test('bridgePidsOf finds the engine bridge that is a grandchild of the root and leaves out the others', () => {
  const listing = [
    '500 1 app',
    '510 500 plugin-host',
    '511 510 java --lsp /x/engine.jar',
    '512 510 java --lsp /x/other.jar',
    '513 500 java /x/engine.jar',
    '514 1 java --lsp /x/engine.jar',
  ].join('\n');
  assert.deepEqual(bridgePidsOf({ listing, rootPid: 500, engineJar: '/x/engine.jar' }), [511]);
});

// A fake clock for pollPastedText: the sleep moves the clock on by the interval, so no real time passes.
function pastedClock() {
  let now = 0;
  return { now: () => now, sleep: async (ms) => { now += ms; } };
}

test('pollPastedText answers the text with the target package, not the first read of a listed file', async () => {
  const clock = pastedClock();
  const texts = ['package wrong.place;', 'package wrong.place;', 'package demo.b;'];
  let reads = 0;
  const answer = await pollPastedText({
    listNew: async () => ['Pasted.java'],
    readText: async () => texts[Math.min(reads++, texts.length - 1)],
    targetPackage: 'demo.b',
    sleep: clock.sleep, pollMs: 100, limitMs: 10000, now: clock.now,
  });
  assert.equal(answer, 'package demo.b;');
});

test('pollPastedText answers the last text read when the limit passes with the wrong package, and reads more than once', async () => {
  const clock = pastedClock();
  let reads = 0;
  const answer = await pollPastedText({
    listNew: async () => ['Pasted.java'],
    readText: async () => { reads++; return 'package wrong.place;'; },
    targetPackage: 'demo.b',
    sleep: clock.sleep, pollMs: 100, limitMs: 1000, now: clock.now,
  });
  assert.equal(answer, 'package wrong.place;');
  assert.ok(reads > 1, `more than one read, was ${reads}`);
});

test('pollPastedText answers the empty string when no new file is ever listed', async () => {
  const clock = pastedClock();
  const answer = await pollPastedText({
    listNew: async () => [],
    readText: async () => 'never read',
    targetPackage: 'demo.b',
    sleep: clock.sleep, pollMs: 100, limitMs: 1000, now: clock.now,
  });
  assert.equal(answer, '');
});

test('pollPastedText answers the text of a file listed only at the third poll', async () => {
  const clock = pastedClock();
  let polls = 0;
  const answer = await pollPastedText({
    listNew: async () => (++polls < 3 ? [] : ['Pasted.java']),
    readText: async () => 'package demo.b;\nclass Pasted {}',
    targetPackage: 'demo.b',
    sleep: clock.sleep, pollMs: 100, limitMs: 10000, now: clock.now,
  });
  assert.equal(answer, 'package demo.b;\nclass Pasted {}');
  assert.equal(polls, 3);
});
