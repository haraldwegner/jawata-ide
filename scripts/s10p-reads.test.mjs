// Tests the pure readers of the C5 window check on sample values; no window, no process is started.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seatsListReading, seatRefusedReading, notBuiltLine, adapterReading } from './s10p-reads.mjs';

test('seatsListReading is ok when both seat names are whole words in the Seats text', () => {
  const tabText = 'Seats\nstandin-seat  program: stand-in\nsecond-seat  program: none';
  assert.equal(
    seatsListReading({ tabText, seatNames: ['standin-seat', 'second-seat'] }),
    'READ seats-engine-list: ok',
  );
});

test('seatsListReading fails and names the seat that is missing', () => {
  const tabText = 'Seats\nstandin-seat  program: stand-in';
  assert.equal(
    seatsListReading({ tabText, seatNames: ['standin-seat', 'second-seat'] }),
    `READ seats-engine-list: FAIL the Seats tab lacks second-seat, it reads ${tabText}`,
  );
});

test('seatsListReading fails for an empty name list', () => {
  assert.match(seatsListReading({ tabText: 'Seats', seatNames: [] }), /^READ seats-engine-list: FAIL /);
});

test('seatsListReading fails for an empty text', () => {
  assert.match(seatsListReading({ tabText: '', seatNames: ['standin-seat'] }), /^READ seats-engine-list: FAIL /);
});

test('seatRefusedReading is ok when the engine reason is in the Seats text', () => {
  const reason = 'refused by the stand-in engine: program not installed';
  const tabText = `Seats\nstandin-seat  ${reason}`;
  assert.equal(seatRefusedReading({ tabText, reason }), 'READ seats-refused-reason: ok');
});

test('seatRefusedReading fails when the engine reason is not in the Seats text', () => {
  const reason = 'refused by the stand-in engine: program not installed';
  assert.match(
    seatRefusedReading({ tabText: 'Seats\nstandin-seat  program: stand-in', reason }),
    /^READ seats-refused-reason: FAIL the engine's reason /,
  );
});

test('seatRefusedReading fails when the reason is empty', () => {
  assert.match(
    seatRefusedReading({ tabText: 'Seats', reason: '' }),
    /^READ seats-refused-reason: FAIL /,
  );
});

test('notBuiltLine of profiler-hottest and no screen is the NOT BUILT line', () => {
  assert.equal(notBuiltLine('profiler-hottest', 'no screen'), 'NOT BUILT: profiler-hottest: no screen');
});

test('adapterReading is ok for a pass line and no fail line', () => {
  assert.equal(adapterReading({ suiteOutput: '  12 passing (3s)\n' }), 'READ adapter-second-host: ok');
});

test('adapterReading fails and names the failing line when a fail line is there', () => {
  const suiteOutput = '  10 passing (3s)\n  2 failing\n';
  assert.equal(adapterReading({ suiteOutput }), 'READ adapter-second-host: FAIL 2 failing');
});

test('adapterReading fails with no pass line for an empty output', () => {
  assert.equal(adapterReading({ suiteOutput: '' }), 'READ adapter-second-host: FAIL no pass line');
});

test('the window driver names the readers and the app helpers', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, 's10p-check.mjs'), 'utf8');
  for (const name of ['seatsListReading', 'seatRefusedReading', 'adapterReading', 'notBuiltLine', 'stopApp', 'assertNoRealAgent', 'makeStandInPath']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});
