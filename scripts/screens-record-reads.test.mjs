// Tests the pure readers of the screens recorder (screens-record-reads.mjs) and the text of its driver (screens-record-check.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serveReading, recordedReading, recordLine, recordExitCode, recordSettings } from './screens-record-reads.mjs';

const COMPLETE = JSON.stringify({
  engineUrl: 'http://127.0.0.1:1111', engineToken: 'tok', doorUrl: 'http://127.0.0.1:2222', doorKey: 'key', workspace: '/w', pids: [1, 2],
});

test('serveReading of a complete serve.json text is ok and gives the parsed engineUrl', () => {
  const reading = serveReading(COMPLETE);
  assert.equal(reading.ok, true);
  assert.equal(reading.serve.engineUrl, 'http://127.0.0.1:1111');
});

test('serveReading of a text missing doorKey is not ok and its why names doorKey', () => {
  const text = JSON.stringify({ engineUrl: 'a', engineToken: 'b', doorUrl: 'c', workspace: 'd' });
  const reading = serveReading(text);
  assert.equal(reading.ok, false);
  assert.ok(reading.why.includes('doorKey'), reading.why);
});

test('serveReading of text that is not JSON is not ok', () => {
  assert.equal(serveReading('not json').ok, false);
});

test('recordedReading of a two-key object with one ok false entry counts two calls, one ok, and names that key as failed', () => {
  const text = JSON.stringify({ getDashboard: { source: 'door', ok: true, answer: {} }, seatsView: { source: 'engine', ok: false, error: 'x' } });
  const summary = recordedReading(text);
  assert.equal(summary.calls, 2);
  assert.equal(summary.okCalls, 1);
  assert.deepEqual(summary.failedNames, ['seatsView']);
});

test('recordedReading of an empty text and of an array gives zero calls', () => {
  assert.equal(recordedReading('').calls, 0);
  assert.equal(recordedReading('[]').calls, 0);
});

test('recordLine of three calls with one failed is the ok line with 3 calls and 1 failed', () => {
  const summary = { calls: 3, okCalls: 2, failedNames: ['seatsView'] };
  assert.equal(recordLine(summary), 'READ screens-record: ok 3 calls recorded (1 failed)');
});

test('recordLine of zero calls is the FAIL line naming the empty answers file', () => {
  assert.equal(recordLine({ calls: 0, okCalls: 0, failedNames: [] }), 'READ screens-record: FAIL the answers file holds no calls');
});

test('recordExitCode gives 2 when the window did not run, even with five calls; 0 when it ran with one call; 1 when it ran with none', () => {
  assert.equal(recordExitCode({ ran: false, calls: 5 }), 2);
  assert.equal(recordExitCode({ ran: true, calls: 1 }), 0);
  assert.equal(recordExitCode({ ran: true, calls: 0 }), 1);
});

test('recordSettings gives the exact settings object for the sample arguments', () => {
  assert.deepEqual(recordSettings('/n', '/s.mjs', '/serve.json', '/h'), {
    jawataChat: { studio: { command: '/n', args: ['/s.mjs', '/h', '/serve.json'], handoffDir: '/h' }, screens: true },
  });
});

test('the driver screens-record-check.mjs names JAWATA_SCREENS_RECORD, recordSettings, recordExitCode and stopApp, and never names engineToken', () => {
  const text = readFileSync(new URL('./screens-record-check.mjs', import.meta.url), 'utf8');
  for (const name of ['JAWATA_SCREENS_RECORD', 'recordSettings(', 'recordExitCode(', 'stopApp(']) {
    assert.ok(text.includes(name), `the driver names ${name}`);
  }
  assert.equal(text.includes('engineToken'), false, 'the driver never names engineToken');
});
