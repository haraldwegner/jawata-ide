// Tests the pure readers of the C5 window check on sample values; no window, no process is started.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seatsListReading, seatRefusedReading, notBuiltLine, adapterReading, seatSwitchDiag, collapsed, SEAT_CHECKBOX_SELECTOR, standInReadiness, seatsTabReading } from './s10p-reads.mjs';

// The text the Screens frame reads with the Seats tab open and no refusal shown (the page text of the failed job).
const PAGE_TEXT = 'jawata-ide 1 workspace · 1 project Dashboard Memory Reporting Seats Workflow Comments Settings Help Configuration standin-engine-marker Save as… You type these On standin-seat (//standin) stand-in seat Engines · standin-version (1 running)';
const REASON = 'the stand-in engine has no answer for seatChange';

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

test('seatRefusedReading is ok when the seat name and the reason follow on the page', () => {
  const tabText = `${PAGE_TEXT} standin-seat: ${REASON}`;
  assert.equal(
    seatRefusedReading({ tabText, reason: REASON, seatName: 'standin-seat' }),
    'READ seats-refused-reason: ok',
  );
});

test('seatRefusedReading fails when the page text has no refusal', () => {
  assert.match(
    seatRefusedReading({ tabText: PAGE_TEXT, reason: REASON, seatName: 'standin-seat' }),
    /^READ seats-refused-reason: FAIL /,
  );
});

test('seatRefusedReading fails when the reason is shown but not after the seat name', () => {
  assert.match(
    seatRefusedReading({ tabText: `${PAGE_TEXT} ${REASON}`, reason: REASON, seatName: 'standin-seat' }),
    /^READ seats-refused-reason: FAIL /,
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

test('seatSwitchDiag says the seat line is not in the frame when no line was given', () => {
  assert.equal(
    seatSwitchDiag({ lineHtml: null, tabText: 'x' })[0],
    'DIAG seat-line: no .seat-line in the frame',
  );
});

test('seatSwitchDiag cuts the seat line to 600 characters after its prefix', () => {
  const line = seatSwitchDiag({ lineHtml: 'a'.repeat(900), tabText: 'x' })[0];
  assert.equal(line, `DIAG seat-line: ${'a'.repeat(600)}`);
});

test('seatSwitchDiag collapses and trims the tab text on its second line', () => {
  const lines = seatSwitchDiag({ lineHtml: null, tabText: '\n\n  Configuration \n standin-engine-marker' });
  assert.equal(lines[1], 'DIAG seats-tab-text: Configuration standin-engine-marker');
});

test('no seatSwitchDiag line contains the FAIL marker', () => {
  for (const line of seatSwitchDiag({ lineHtml: '<div class="seat-line"><label class="screen-check seat-on">On</label></div>', tabText: 'Seats standin-seat' })) {
    assert.ok(!line.includes(': FAIL '), `a DIAG line holds the FAIL marker: ${line}`);
  }
});

test('collapsed turns whitespace runs into one space, trims, and cuts to the limit', () => {
  assert.equal(collapsed('\n\t a   b ', 160), 'a b');
});

test('the window driver reads the seat switch in a wait, prints the diagnosis and a picture of the Seats tab', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, 's10p-check.mjs'), 'utf8');
  for (const name of ['seatSwitchDiag', 'switchMs', 'PICTURE', 's10p-seats-tab.png']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('the window driver looks for the seat switch once, inside its wait loop', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, 's10p-check.mjs'), 'utf8');
  const look = 'frame.$(SEAT_CHECKBOX_SELECTOR)';
  assert.equal(text.split(look).length - 1, 1, 'the single look at the seat switch is not exactly one');
  const wait = text.indexOf('WAIT.switchMs');
  assert.ok(wait !== -1, 'the driver has no WAIT.switchMs limit for its wait loop');
  assert.ok(wait < text.indexOf(look), 'the look is not after the wait limit that bounds its loop');
});

test('SEAT_CHECKBOX_SELECTOR is the checkbox inside the On label of a seat line', () => {
  assert.equal(SEAT_CHECKBOX_SELECTOR, '.seat-on input[type="checkbox"]');
});

test('the window driver clicks the seat checkbox and names no command switch or row summary', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, 's10p-check.mjs'), 'utf8');
  assert.ok(text.split('SEAT_CHECKBOX_SELECTOR').length - 1 >= 2, 'the driver does not import and use SEAT_CHECKBOX_SELECTOR');
  for (const gone of ['.seat-command', 'SEAT_SWITCH_SELECTOR', 'SEAT_ROW_SUMMARY_SELECTOR']) {
    assert.ok(!text.includes(gone), `the driver still names ${gone}`);
  }
  assert.ok(text.includes('s10p-seats-refusal.png'), 'the driver takes no picture of the refusal');
});

const SEATS_TAB_TEXT = 'jawata-ide 1 workspace · 1 project Dashboard Memory Reporting Seats Workflow Comments Settings Help Help & Documentation jawata-studio Help';
const SEATS_TAB_STANDIN = 'jawata-ide Dashboard Memory Reporting Seats Workflow Comments Settings Help Configuration standin-engine-marker Save as… You type these On standin-seat (//standin) stand-in seat Engines · standin-version (1 running)';

test('standInReadiness is up when the handoff folder holds stand-in.pid', () => {
  assert.deepEqual(standInReadiness({ entries: ['stand-in.pid'], waitedMs: 0, limitMs: 30000 }), { state: 'up' });
});

test('standInReadiness is waiting when there is no pid file and the limit has not passed', () => {
  assert.deepEqual(standInReadiness({ entries: [], waitedMs: 1000, limitMs: 30000 }), { state: 'waiting' });
});

test('standInReadiness is down at the limit, with the FAIL line naming the folder entries', () => {
  const result = standInReadiness({ entries: ['x'], waitedMs: 30000, limitMs: 30000 });
  assert.equal(result.state, 'down');
  assert.equal(
    result.line,
    'READ seats-engine-list: FAIL the stand-in studio did not start within 30000 ms: the handoff folder holds x',
  );
});

test('standInReadiness at the limit with an empty folder says the folder holds nothing', () => {
  assert.match(standInReadiness({ entries: [], waitedMs: 30000, limitMs: 30000 }).line, /the handoff folder holds \(nothing\)$/);
});

test('seatsTabReading is not done before the limit when the seat is not shown', () => {
  assert.deepEqual(
    seatsTabReading({ tabText: SEATS_TAB_TEXT, seatNames: ['standin-seat'], waitedMs: 1000, limitMs: 20000 }),
    { done: false },
  );
});

test('seatsTabReading is done at the limit with the FAIL line naming the missing seat', () => {
  const result = seatsTabReading({ tabText: SEATS_TAB_TEXT, seatNames: ['standin-seat'], waitedMs: 20000, limitMs: 20000 });
  assert.equal(result.done, true);
  assert.ok(result.line.startsWith('READ seats-engine-list: FAIL the Seats tab lacks standin-seat'), result.line);
});

test('seatsTabReading is done at once with the ok line when the seat is shown', () => {
  assert.deepEqual(
    seatsTabReading({ tabText: SEATS_TAB_STANDIN, seatNames: ['standin-seat'], waitedMs: 0, limitMs: 20000 }),
    { done: true, line: 'READ seats-engine-list: ok' },
  );
});

test('the window driver checks the stand-in before the Screens view is opened, and polls the Seats tab', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, 's10p-check.mjs'), 'utf8');
  for (const name of ['standInReadiness', 'seatsTabReading', 'standInMs', 'seatsMs']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
  const start = text.indexOf('async function main');
  const ready = text.indexOf('standInReadiness(', start);
  const screens = text.indexOf('SCREENS_VIEW_QUERY', start);
  assert.ok(ready !== -1 && ready < screens, 'the stand-in check does not come before the Screens view is opened');
});

test('the window driver prints the tab labels and the stand-in pid when the Seats tab reading fails', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, 's10p-check.mjs'), 'utf8');
  assert.ok(text.includes('DIAG tab-labels'), 'the driver does not print DIAG tab-labels');
  assert.ok(text.includes('DIAG standin-pid'), 'the driver does not print DIAG standin-pid');
});
