// Tests for waitForPaletteRow: the palette is read again until a row holds the typed text, or the time limit ends.
// The stand-in page answers its evaluate calls with scripted row lists in order; sleep and now are scripted with a fake clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitForPaletteRow, paletteReading } from './java-commands-window.mjs';

// A page stand-in: evaluate answers the scripted row lists in order, the last one again when the list runs out.
function standIn(answers) {
  const evaluated = [];
  const reads = [...answers];
  return {
    evaluated,
    async evaluate(fn, ...args) {
      evaluated.push(args);
      return reads.length > 1 ? reads.shift() : reads[0];
    },
  };
}

// A fake clock: now answers the time, and sleep moves it on by the milliseconds slept.
function fakeClock() {
  let time = 0;
  const sleeps = [];
  return {
    sleeps,
    now: () => time,
    sleep: async ms => { sleeps.push(ms); time += ms; },
  };
}

test('a first read that holds the typed text answers null at once, with one read and no sleep', async () => {
  const page = standIn([['About', 'Java: Build Project']]);
  const clock = fakeClock();
  const result = await waitForPaletteRow({
    page, typed: 'Java: Build', sleep: clock.sleep, pollMs: 100, limitMs: 1000, now: clock.now,
  });
  assert.equal(result, null);
  assert.equal(page.evaluated.length, 1);
  assert.deepEqual(clock.sleeps, []);
});

test('a row that appears at the third read answers null, having slept exactly twice with pollMs', async () => {
  const page = standIn([['About'], ['About'], ['Java: Build Project']]);
  const clock = fakeClock();
  const result = await waitForPaletteRow({
    page, typed: 'Java: Build', sleep: clock.sleep, pollMs: 100, limitMs: 1000, now: clock.now,
  });
  assert.equal(result, null);
  assert.equal(page.evaluated.length, 3);
  assert.deepEqual(clock.sleeps, [100, 100]);
});

test('when no row ever holds the text it answers the paletteReading message for the last rows read, after at least two reads', async () => {
  const rows = ['About', 'Agent Control', 'Agent Control: Focus on Agent Control View'];
  const page = standIn([rows]);
  const clock = fakeClock();
  const result = await waitForPaletteRow({
    page, typed: 'Java: Build', sleep: clock.sleep, pollMs: 100, limitMs: 500, now: clock.now,
  });
  assert.equal(result, paletteReading({ typed: 'Java: Build', rows }));
  assert.ok(page.evaluated.length >= 2, `expected at least two reads, got ${page.evaluated.length}`);
});

test('with limitMs 0 it reads at least once, does not sleep, and answers the message', async () => {
  const rows = ['About'];
  const page = standIn([rows]);
  const clock = fakeClock();
  const result = await waitForPaletteRow({
    page, typed: 'Java: Build', sleep: clock.sleep, pollMs: 100, limitMs: 0, now: clock.now,
  });
  assert.equal(result, paletteReading({ typed: 'Java: Build', rows }));
  assert.ok(page.evaluated.length >= 1);
  assert.deepEqual(clock.sleeps, []);
});

test('the match is case-insensitive, as paletteReading is', async () => {
  const page = standIn([['About', 'java: build project']]);
  const clock = fakeClock();
  const result = await waitForPaletteRow({
    page, typed: 'JAVA: BUILD', sleep: clock.sleep, pollMs: 100, limitMs: 1000, now: clock.now,
  });
  assert.equal(result, null);
});
