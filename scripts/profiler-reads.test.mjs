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

test('the driver never uses flock and passes no key to console.log', () => {
  const text = DRIVER();
  assert.equal(text.includes('flock'), false, 'the driver uses flock');
  assert.equal(/console\.log\([^)]*\bkey\b/.test(text), false, 'a console.log names the key');
});
