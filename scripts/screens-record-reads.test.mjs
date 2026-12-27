// Tests the pure readers of the screens recorder (screens-record-reads.mjs) and the text of its driver (screens-record-check.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serveReading, recordedReading, recordLine, recordExitCode, recordSettings, expectedCalls, replayEnvironment, replayLine, REPLAY_COMMAND_QUERY, expectedRecordedCalls, maxExpectedCalls, MANAGER_ONLY_CALLS } from './screens-record-reads.mjs';

const PLUGIN = fileURLToPath(new URL('./replay-plugin/', import.meta.url));
const ROOT_PACKAGE = fileURLToPath(new URL('../package.json', import.meta.url));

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

// Instruction 1: the scratch replay plugin under scripts/replay-plugin (CommonJS, loaded here without the vscode module).
const plugin = () => createRequire(import.meta.url)(`${PLUGIN}extension.js`);

test('replayRequest answers null for an empty environment and for an empty OUT', () => {
  assert.equal(plugin().replayRequest({}), null);
  assert.equal(plugin().replayRequest({ JAWATA_SCREENS_REPLAY_OUT: '' }), null);
});

test('replayRequest with all four variables set answers out, module, studio and fixtures as given', () => {
  const env = {
    JAWATA_SCREENS_REPLAY_OUT: '/o.json', JAWATA_SCREENS_REPLAY_MODULE: '/m.js', JAWATA_SCREENS_REPLAY_STUDIO: '/s.json', JAWATA_SCREENS_REPLAY_FIXTURES: '/f',
  };
  assert.deepEqual(plugin().replayRequest(env), { out: '/o.json', module: '/m.js', studio: '/s.json', fixtures: '/f' });
});

test('replayRequest with only OUT set still answers an object, the other three as empty strings', () => {
  assert.deepEqual(plugin().replayRequest({ JAWATA_SCREENS_REPLAY_OUT: '/o.json' }), { out: '/o.json', module: '', studio: '', fixtures: '' });
});

test('the plugin package.json has main ./extension.js, activationEvents ["*"] and the command jawataReplay.run', () => {
  const manifest = JSON.parse(readFileSync(`${PLUGIN}package.json`, 'utf8'));
  assert.equal(manifest.main, './extension.js');
  assert.deepEqual(manifest.activationEvents, ['*']);
  assert.ok(manifest.contributes.commands.some((c) => c.command === 'jawataReplay.run'), 'the command jawataReplay.run');
});

test('the plugin folder holds exactly package.json and extension.js under scripts/', () => {
  assert.deepEqual(readdirSync(PLUGIN).sort(), ['extension.js', 'package.json']);
  assert.ok(PLUGIN.includes('/scripts/replay-plugin/'), PLUGIN);
});

test('the root package.json does not name replay-plugin', () => {
  assert.equal(readFileSync(ROOT_PACKAGE, 'utf8').includes('replay-plugin'), false);
});

// Instruction 2: the pure replay readers.
test('expectedCalls counts the keys of a studio answers object and is 0 for an array, for text that is not JSON, and for the empty string', () => {
  assert.equal(expectedCalls(JSON.stringify({ a: 1, b: 2, c: 3 })), 3);
  assert.equal(expectedCalls('[]'), 0);
  assert.equal(expectedCalls('not json'), 0);
  assert.equal(expectedCalls(''), 0);
});

test('replayEnvironment answers exactly the five replay entries, THEIA_PLUGINS naming the plugins folder', () => {
  assert.deepEqual(replayEnvironment({ out: 'o', module: 'm', studio: 's', fixtures: 'f', pluginsFolder: '/p' }), {
    JAWATA_SCREENS_REPLAY_OUT: 'o', JAWATA_SCREENS_REPLAY_MODULE: 'm', JAWATA_SCREENS_REPLAY_STUDIO: 's', JAWATA_SCREENS_REPLAY_FIXTURES: 'f', THEIA_PLUGINS: 'local-dir:/p',
  });
});

test('replayLine with 55 recorded, 55 expected and no error is the ok line ending 55 expected', () => {
  const line = replayLine({ calls: 55, okCalls: 55, failedNames: [] }, 55, '');
  assert.ok(line.startsWith('READ screens-record: ok 55 calls recorded'), line);
  assert.ok(line.endsWith('55 expected'), line);
});

test('replayLine with 12 recorded and 55 expected is the FAIL line with both counts', () => {
  assert.equal(replayLine({ calls: 12, okCalls: 12, failedNames: [] }, 55, ''), 'READ screens-record: FAIL 12 calls recorded, 55 expected');
});

test('replayLine with 0 expected never answers ok', () => {
  assert.ok(replayLine({ calls: 0, okCalls: 0, failedNames: [] }, 0, '').startsWith('READ screens-record: FAIL'));
});

test('replayLine with an error text answers the FAIL line naming the replay and the text, whatever the counts', () => {
  assert.equal(replayLine({ calls: 55, okCalls: 55, failedNames: [] }, 55, 'boom'), 'READ screens-record: FAIL the replay failed: boom');
});

test('recordExitCode with expected: ran false is 2; 55 of 55 is 0; 12 of 55 is 1; without expected, 3 calls is 0 and 0 calls is 1', () => {
  assert.equal(recordExitCode({ ran: false, calls: 55, expected: 55 }), 2);
  assert.equal(recordExitCode({ ran: true, calls: 55, expected: 55 }), 0);
  assert.equal(recordExitCode({ ran: true, calls: 12, expected: 55 }), 1);
  assert.equal(recordExitCode({ ran: true, calls: 3, expected: undefined }), 0);
  assert.equal(recordExitCode({ ran: true, calls: 0, expected: undefined }), 1);
});

test('REPLAY_COMMAND_QUERY is the palette text of the replay command', () => {
  assert.equal(REPLAY_COMMAND_QUERY, 'Jawata Replay: Run');
});

// Instruction 3: the driver's text (the replay is run through the scratch plugin; the count comes from the studio answers at run time).
const DRIVER = () => readFileSync(new URL('./screens-record-check.mjs', import.meta.url), 'utf8');

test('the driver names replay-plugin, replayEnvironment, REPLAY_COMMAND_QUERY and expectedCalls', () => {
  const text = DRIVER();
  for (const name of ['replay-plugin', 'replayEnvironment', 'REPLAY_COMMAND_QUERY', 'expectedCalls']) assert.ok(text.includes(name), name);
});

test('the driver holds the compile-tests message and the three default paths', () => {
  const text = DRIVER();
  assert.ok(text.includes("the chat's compile-tests row must run first"), 'the compile message');
  for (const path of [
    '/tmp/28l-chat-merge/packages/vscode/out/test-visual/screensReplay.js',
    '/tmp/live-screens-answers.json',
    '/tmp/28l-mcp-s6b/org.jawata.mcp.tests/test-resources/screens',
  ]) assert.ok(text.includes(path), path);
});

test('the driver text holds no literal 55 and the reads module holds no literal 55', () => {
  const literal = /(?<![0-9])55(?![0-9])/;
  assert.equal(literal.test(DRIVER()), false, 'the driver holds no 55');
  assert.equal(literal.test(readFileSync(new URL('./screens-record-reads.mjs', import.meta.url), 'utf8')), false, 'the reads module holds no 55');
});

test('the driver handles the replay error file: its text names .error', () => {
  assert.ok(DRIVER().includes('.error'), 'the driver reads the .error file');
});

// Instruction 1: the manager-only calls count towards the recorded expected count.
const STUDIO3 = JSON.stringify({ getDashboard: { ok: true }, seatsView: { ok: true }, graphView: { ok: true } });
const STUDIO_WITH_STATUS = JSON.stringify({ getDashboard: { ok: true }, seatsView: { ok: true }, resolutionStatus: { ok: true } });
const RECORDED = (...names) => JSON.stringify(Object.fromEntries(names.map((name) => [name, { ok: true }])));
const CORE3 = ['getDashboard', 'seatsView', 'graphView'];

test('the driver names expectedRecordedCalls and maxExpectedCalls', () => {
  const text = DRIVER();
  for (const name of ['expectedRecordedCalls', 'maxExpectedCalls']) assert.ok(text.includes(name), name);
});

test('MANAGER_ONLY_CALLS names resolutionStatus and engineVersions, in that order', () => {
  assert.deepEqual(MANAGER_ONLY_CALLS, ['resolutionStatus', 'engineVersions']);
});

test('expectedRecordedCalls of a 3-call studio and a recording of those 3 plus both manager calls is 5, and the ok line and exit 0 follow', () => {
  const expected = expectedRecordedCalls(STUDIO3, RECORDED(...CORE3, 'resolutionStatus', 'engineVersions'));
  assert.equal(expected, 5);
  assert.equal(replayLine({ calls: 5, okCalls: 5, failedNames: [] }, expected, ''), 'READ screens-record: ok 5 calls recorded (0 failed), 5 expected');
  assert.equal(recordExitCode({ ran: true, calls: 5, expected: 5 }), 0);
});

test('expectedRecordedCalls of a 3-call studio and a recording of those 3 plus only engineVersions is 4', () => {
  assert.equal(expectedRecordedCalls(STUDIO3, RECORDED(...CORE3, 'engineVersions')), 4);
});

test('expectedRecordedCalls of a 3-call studio and a recording of exactly those 3 is 3, and a recording of 2 of them is still 3 so 2 recorded is the FAIL line', () => {
  assert.equal(expectedRecordedCalls(STUDIO3, RECORDED(...CORE3)), 3);
  assert.equal(expectedRecordedCalls(STUDIO3, RECORDED('getDashboard', 'seatsView')), 3);
  assert.equal(replayLine({ calls: 2, okCalls: 2, failedNames: [] }, 3, ''), 'READ screens-record: FAIL 2 calls recorded, 3 expected');
});

test('expectedRecordedCalls ignores a recorded call that is neither studio nor manager: 3 studio calls plus somethingElse is 3, and 4 recorded is FAIL with exit 1', () => {
  const expected = expectedRecordedCalls(STUDIO3, RECORDED(...CORE3, 'somethingElse'));
  assert.equal(expected, 3);
  assert.equal(replayLine({ calls: 4, okCalls: 4, failedNames: [] }, expected, ''), 'READ screens-record: FAIL 4 calls recorded, 3 expected');
  assert.equal(recordExitCode({ ran: true, calls: 4, expected }), 1);
});

test('expectedRecordedCalls adds only the manager call the studio lacks: a studio holding resolutionStatus plus a recording with engineVersions is 4', () => {
  assert.equal(expectedRecordedCalls(STUDIO_WITH_STATUS, RECORDED('getDashboard', 'seatsView', 'resolutionStatus', 'engineVersions')), 4);
});

test('expectedRecordedCalls is 0 for a studio text that is not a JSON object, whatever the recorded text is', () => {
  for (const studio of ['', '[]', 'not json']) assert.equal(expectedRecordedCalls(studio, RECORDED(...CORE3, 'engineVersions')), 0, studio);
});

test('expectedRecordedCalls for a valid studio is the studio count when the recorded text is empty or not JSON', () => {
  assert.equal(expectedRecordedCalls(STUDIO3, ''), 3);
  assert.equal(expectedRecordedCalls(STUDIO3, 'not json'), 3);
});

test('maxExpectedCalls of a 3-call studio is 5, of a studio holding resolutionStatus is 4, and of a text that is not a JSON object is 0', () => {
  assert.equal(maxExpectedCalls(STUDIO3), 5);
  assert.equal(maxExpectedCalls(STUDIO_WITH_STATUS), 4);
  for (const studio of ['[]', 'not json', '']) assert.equal(maxExpectedCalls(studio), 0, studio);
});
