// Tests the pure readers of the profiler window check (profiler-reads.mjs) and the text of its driver (profiler-check.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as reads from './profiler-reads.mjs';

// The Java source of Loop: plain text that names the class, its spin method and the clock it reads.
test('loopClassText parses as plain text holding class Loop, spin and nanoTime', () => {
  const text = reads.loopClassText();
  for (const word of ['class Loop', 'spin', 'nanoTime']) assert.ok(text.includes(word), `the source holds ${word}`);
});

// A first row naming a method of Loop reads ok with that name in the line.
test('a first row Loop.spin reads ok with that name in the line', () => {
  const reading = reads.profileRowsReading({ frameText: 'Profile', rowNames: ['Loop.spin', 'java.lang.Thread.sleep'], failedText: '' });
  assert.equal(reading.ok, true);
  assert.equal(reading.line, 'READ profiler-hottest: ok Loop.spin');
});

// A first row naming no method of Loop reads FAIL with the frame text.
test('a first row java.lang.Thread.sleep reads FAIL with the frame text', () => {
  const reading = reads.profileRowsReading({ frameText: 'Thread.sleep 12 samples', rowNames: ['java.lang.Thread.sleep'], failedText: '' });
  assert.equal(reading.ok, false);
  assert.equal(reading.line, 'READ profiler-hottest: FAIL Thread.sleep 12 samples');
});

// No rows reads FAIL.
test('no rows reads FAIL', () => {
  const reading = reads.profileRowsReading({ frameText: 'nothing yet', rowNames: [], failedText: '' });
  assert.equal(reading.ok, false);
  assert.ok(reading.line.startsWith('READ profiler-hottest: FAIL'), reading.line);
});

// Extra whitespace in the frame text is collapsed to single spaces in the FAIL line.
test('frame text with extra whitespace is collapsed to single spaces in the FAIL line', () => {
  const reading = reads.profileRowsReading({ frameText: 'a   b\n\n c', rowNames: [], failedText: '' });
  assert.equal(reading.line, 'READ profiler-hottest: FAIL a b c');
});

// The NOT BUILT line and the PICTURE line are exact.
test('notBuiltLine and pictureLine give the exact lines', () => {
  assert.equal(reads.notBuiltLine('no session'), 'NOT BUILT: profiler-hottest: no session');
  assert.equal(reads.pictureLine('/tmp/28l-profiler-check/x.png'), 'PICTURE /tmp/28l-profiler-check/x.png');
});

// The no-session text of profileHost.ts (line 21) is recognised; a table text is not.
test('noSessionReading is true for the profileHost.ts text and false for a table text', () => {
  const noSession = 'No program of yours is running under the jawata debugger. Start one with Run and Debug, then record again.';
  assert.equal(reads.noSessionReading(noSession), true);
  assert.equal(reads.noSessionReading('Thread.sleep 12 samples 40%'), false);
});

// The driver's text.
const DRIVER = () => readFileSync(new URL('./profiler-check.mjs', import.meta.url), 'utf8');

test('the driver names serveReading, launchConfigurationText, loopClassText, profileRowsReading, notBuiltLine, pictureLine and noSessionReading', () => {
  const text = DRIVER();
  for (const name of ['serveReading', 'launchConfigurationText', 'loopClassText', 'profileRowsReading', 'notBuiltLine', 'pictureLine', 'noSessionReading']) {
    assert.ok(text.includes(name), `the driver names ${name}`);
  }
});

test('the driver names F5, the palette title, the record button class and the check folder', () => {
  const text = DRIVER();
  for (const name of ['F5', 'jawata Java: Profile the Running Program', '.profile-record', '/tmp/28l-profiler-check']) {
    assert.ok(text.includes(name), `the driver names ${name}`);
  }
});

// C5e g2: a FAIL line comes with its PICTURE line in front of it.
test('C5e g2: failWithPicture gives the PICTURE line and then the FAIL line, joined by a newline', () => {
  assert.equal(
    reads.failWithPicture('could not run: x', '/tmp/28l-profiler-check/profiler-fail.png'),
    'PICTURE /tmp/28l-profiler-check/profiler-fail.png\nFAIL profiler-check: could not run: x',
  );
});

// C5e g2: the driver waits for the File menu item before the first Open File step, for at most menuMs 30000.
test('C5e g2: the driver holds menuMs: 30000 and polls the menu bar for File inside main, before the first openFileThroughPopUp call', () => {
  const text = DRIVER();
  assert.ok(text.includes('menuMs: 30000'), 'menuMs: 30000');
  const mainStart = text.indexOf('async function main()');
  const poll = text.indexOf('WAIT.menuMs', mainStart);
  const call = text.indexOf('await openFileThroughPopUp(', mainStart);
  assert.ok(poll !== -1 && call !== -1 && poll < call, `poll at ${poll}, first call at ${call}`);
  assert.ok(text.slice(poll, call).includes("'.lm-MenuBar-item'"), 'the poll reads .lm-MenuBar-item');
});

// C5e g2: the driver photographs a failure into the check's folder through failWithPicture.
test('C5e g2: the driver names failWithPicture and profiler-fail.png', () => {
  const text = DRIVER();
  assert.ok(text.includes('failWithPicture'), 'failWithPicture');
  assert.ok(text.includes('profiler-fail.png'), 'profiler-fail.png');
});

// C5e g2: the could-not-run FAIL is no longer printed with console.log directly.
test('C5e g2: the driver does not print the could not run FAIL with console.log directly', () => {
  assert.equal(DRIVER().includes('console.log(`FAIL profiler-check: could not run'), false);
});

// C5f profiler: the page writes a method of Loop as Loop#spin; the first row naming it reads ok with that name.
test('C5f profiler: a first row named Loop#spin reads ok with the name in the line', () => {
  const reading = reads.profileRowsReading({ frameText: 'Profile', rowNames: ['Loop#spin'], failedText: '' });
  assert.equal(reading.ok, true);
  assert.equal(reading.line, 'READ profiler-hottest: ok Loop#spin');
});

// C5f profiler: a first row naming no method of Loop still reads FAIL with the collapsed frame text.
test('C5f profiler: a first row Other#run reads FAIL with the collapsed frame text', () => {
  const reading = reads.profileRowsReading({ frameText: 'Other#run  12 samples', rowNames: ['Other#run'], failedText: '' });
  assert.equal(reading.ok, false);
  assert.equal(reading.line, 'READ profiler-hottest: FAIL Other#run 12 samples');
});

test('the driver never uses flock and passes no key to console.log', () => {
  const text = DRIVER();
  assert.equal(text.includes('flock'), false, 'the driver uses flock');
  assert.equal(/console\.log\([^)]*\bkey\b/.test(text), false, 'a console.log names the key');
});
