// Tests the pure readers of the screens recorder (screens-record-reads.mjs) and the text of its driver (screens-record-check.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveReading, recordedReading, recordLine, recordSettings, callNamesOf, dispatchComparison, compareLine, compareExitCode, callMessage, callEnvelopeId } from './screens-record-reads.mjs';
import * as reads from './screens-record-reads.mjs';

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

test('recordSettings gives the exact settings object for the sample arguments', () => {
  assert.deepEqual(recordSettings('/n', '/s.mjs', '/serve.json', '/h'), {
    jawataChat: { studio: { command: '/n', args: ['/s.mjs', '/h', '/serve.json'], handoffDir: '/h' }, screens: true },
  });
});

// The driver's text.
const DRIVER = () => readFileSync(new URL('./screens-record-check.mjs', import.meta.url), 'utf8');
const MODULE = () => readFileSync(new URL('./screens-record-reads.mjs', import.meta.url), 'utf8');

test('the driver names JAWATA_SCREENS_RECORD, recordSettings(, callNamesToPost(, dispatchComparison(, compareLine(, compareExitCode(, stopApp( and dispatched.txt, and never names engineToken', () => {
  const text = DRIVER();
  for (const name of ['JAWATA_SCREENS_RECORD', 'recordSettings(', 'callNamesToPost(', 'dispatchComparison(', 'compareLine(', 'compareExitCode(', 'stopApp(', 'dispatched.txt']) {
    assert.ok(text.includes(name), `the driver names ${name}`);
  }
  assert.equal(text.includes('engineToken'), false, 'the driver never names engineToken');
});

test('the driver names none of the replay plugin, the replay variables or the replaced readers', () => {
  const text = DRIVER();
  for (const name of ['replay-plugin', 'JAWATA_SCREENS_REPLAY', 'REPLAY_COMMAND_QUERY', 'replayEnvironment', 'expectedCalls', 'expectedRecordedCalls', 'maxExpectedCalls', 'MANAGER_ONLY_CALLS']) {
    assert.equal(text.includes(name), false, `the driver does not name ${name}`);
  }
});

test('the driver holds the four default paths: the serve file, the answers file, the studio answers and the dispatched file', () => {
  const text = DRIVER();
  for (const path of ['/tmp/c4-live/serve.json', '/tmp/c4-live/ide/answers.json', '/tmp/live-screens-answers.json', '/tmp/c4-live/ide/dispatched.txt']) {
    assert.ok(text.includes(path), path);
  }
});

test('the driver text holds no literal 55 and the reads module holds no literal 55', () => {
  const literal = /(?<![0-9])55(?![0-9])/;
  assert.equal(literal.test(DRIVER()), false, 'the driver holds no 55');
  assert.equal(literal.test(MODULE()), false, 'the reads module holds no 55');
});

test('the driver handles the replay error file: its text names .error', () => {
  assert.ok(DRIVER().includes('.error'), 'the driver reads the .error file');
});

// The new readers of the dispatch comparison.
test('callNamesOf of a 3-key object gives the 3 names in file order', () => {
  assert.deepEqual(callNamesOf(JSON.stringify({ getDashboard: {}, seatsView: {}, graphView: {} })), ['getDashboard', 'seatsView', 'graphView']);
});

test('callNamesOf of an array, text that is not JSON, the empty text and null gives no names', () => {
  for (const text of ['[]', 'not json', '', 'null']) assert.deepEqual(callNamesOf(text), [], text);
});

test('dispatchComparison of a recording that lacks engineVersions gives missing engineVersions; the FAIL line names it; exit 1', () => {
  const comparison = dispatchComparison('getDashboard\nseatsView\nengineVersions\n', JSON.stringify({ getDashboard: { ok: true }, seatsView: { ok: true } }));
  assert.deepEqual(comparison.missing, ['engineVersions']);
  const line = compareLine(comparison, '');
  assert.ok(line.startsWith('READ screens-record: FAIL'), line);
  assert.ok(line.includes('engineVersions'), line);
  assert.equal(compareExitCode({ ran: true, comparison, errorText: '' }), 1);
});

test('a recording whose names equal the dispatched list in another order has no missing and no extra, the ok line and exit 0', () => {
  const comparison = dispatchComparison('a\nb\nc\n', JSON.stringify({ c: { ok: true }, a: { ok: true }, b: { ok: true } }));
  assert.deepEqual(comparison.missing, []);
  assert.deepEqual(comparison.extra, []);
  assert.equal(compareLine(comparison, ''), 'READ screens-record: ok 3 calls recorded, 3 dispatched');
  assert.equal(compareExitCode({ ran: true, comparison, errorText: '' }), 0);
});

test('a recorded call that was not dispatched is extra: the line is the ok line, not a FAIL, and the exit code is 0', () => {
  const comparison = dispatchComparison('a\n', JSON.stringify({ a: { ok: true }, b: { ok: true } }));
  assert.deepEqual(comparison.extra, ['b']);
  const line = compareLine(comparison, '');
  assert.ok(line.startsWith('READ screens-record: ok'), line);
  assert.equal(compareExitCode({ ran: true, comparison, errorText: '' }), 0);
});

test('missing a and extra b give the line READ screens-record: FAIL missing a, the extra name not being a FAIL', () => {
  const comparison = dispatchComparison('a\n', JSON.stringify({ b: { ok: true } }));
  assert.equal(compareLine(comparison, ''), 'READ screens-record: FAIL missing a');
});

test('an error text gives the replay failed line whatever the names, and the exit code is 1', () => {
  const comparison = dispatchComparison('a\n', JSON.stringify({ a: { ok: true } }));
  assert.equal(compareLine(comparison, 'boom'), 'READ screens-record: FAIL the replay failed: boom');
  assert.equal(compareExitCode({ ran: true, comparison, errorText: 'boom' }), 1);
});

test('an empty dispatched text gives the no-call line', () => {
  const comparison = dispatchComparison('', JSON.stringify({ a: { ok: true } }));
  assert.equal(compareLine(comparison, ''), 'READ screens-record: FAIL no call was dispatched');
});

test('compareExitCode with ran false is 2 even when the names are equal', () => {
  const comparison = dispatchComparison('a\n', JSON.stringify({ a: { ok: true } }));
  assert.equal(compareExitCode({ ran: false, comparison, errorText: '' }), 2);
});

test('dispatchComparison ignores blank lines and surrounding spaces in the dispatched text', () => {
  const comparison = dispatchComparison('  a \n\n   \nb\n', JSON.stringify({ a: { ok: true }, b: { ok: true } }));
  assert.deepEqual(comparison.dispatched, ['a', 'b']);
  assert.deepEqual(comparison.missing, []);
});

// The envelope of one call: the content frame posts { command: 'onmessage', data } to its parent (the outer frame's host.js relays it).
// Proves: a call message is the onmessage command with the call as its data, and it holds no target and no channel.
test('callMessage of theme with no args is the onmessage command with the call as data, and holds no target and no channel', () => {
  const message = callMessage(1000000, 'theme', []);
  assert.deepEqual(message, { command: 'onmessage', data: { type: 'call', id: 1000000, name: 'theme', args: [] } });
  assert.equal('target' in message, false);
  assert.equal('channel' in message, false);
});

// Proves: screensArgKeysOf reads the name -> keys entries of the TS table: a list with keys, and an empty list.
test('screens record: screensArgKeysOf of a sample table gives experienceVerb its two keys and theme none', () => {
  const text = "export const SCREENS_ARG_KEYS = {\n  experienceVerb: ['verb', 'args'],\n  theme: [],\n};";
  assert.deepEqual(reads.screensArgKeysOf(text), { experienceVerb: ['verb', 'args'], theme: [] });
});

// Proves: argsFromFixtures gives seatChange its seat and change inputs in the key order of the table, whatever order the inputs hold.
test('screens record: argsFromFixtures gives seatChange the seat and change inputs in key order', () => {
  const fixture = JSON.stringify({ calls: { seatChange: { inputs: { change: { x: 1 }, seat: 'architect' } } } });
  assert.deepEqual(reads.argsFromFixtures('seatChange', [fixture], { seatChange: ['seat', 'change'] }), ['architect', { x: 1 }]);
});

// Proves: inputs holding only the first key give a one-element list, cut after the last key the inputs hold.
test('screens record: argsFromFixtures with only the first key held gives a one-element list', () => {
  const fixture = JSON.stringify({ calls: { seatChange: { inputs: { seat: 'architect' } } } });
  assert.deepEqual(reads.argsFromFixtures('seatChange', [fixture], { seatChange: ['seat', 'change'] }), ['architect']);
});

// Proves: a call name that no fixture holds gives no arguments.
test('screens record: argsFromFixtures of a name no fixture holds gives an empty list', () => {
  const fixture = JSON.stringify({ calls: { getDashboard: { inputs: {} } } });
  assert.deepEqual(reads.argsFromFixtures('theme', [fixture], { theme: ['mode'] }), []);
});

// Proves: callNamesToPost leaves out a studio entry that holds skipped, and keeps the others in file order.
test('screens record: callNamesToPost leaves out an entry that holds skipped', () => {
  const text = JSON.stringify({ a: { source: 'studio', ok: true, answer: {} }, b: { skipped: 'no fixture' }, c: { source: 'studio', ok: true, answer: {} } });
  assert.deepEqual(reads.callNamesToPost(text), ['a', 'c']);
});

// Proves: the driver reads its arguments from the fixtures folder and its key table, and names the fixtures variable.
test('screens record: the driver names callNamesToPost, argsFromFixtures, screensArgKeysOf and JAWATA_SCREENS_FIXTURES', () => {
  const text = DRIVER();
  for (const name of ['callNamesToPost(', 'argsFromFixtures(', 'screensArgKeysOf(', 'JAWATA_SCREENS_FIXTURES']) {
    assert.ok(text.includes(name), `the driver names ${name}`);
  }
});

// Proves: the driver no longer keeps the webview id, the hand-copied list of argument-free calls, or any NOT BUILT branch.
test('screens record: the driver no longer names webviewId, NO_ARGUMENT_CALLS or NOT BUILT', () => {
  const text = DRIVER();
  for (const name of ['webviewId', 'NO_ARGUMENT_CALLS', 'NOT BUILT']) {
    assert.equal(text.includes(name), false, `the driver does not name ${name}`);
  }
});

// Proves: the driver names no environment switch for the product's own files besides JAWATA_SCREENS_FIXTURES.
test('screens record: the driver does not name JAWATA_CHAT_SOURCE', () => {
  assert.equal(DRIVER().includes('JAWATA_CHAT_SOURCE'), false, 'the driver names JAWATA_CHAT_SOURCE');
});

test('callEnvelopeId of 0 is 1000000 and of 5 is 1000005', () => {
  assert.equal(callEnvelopeId(0), 1000000);
  assert.equal(callEnvelopeId(5), 1000005);
});

test('the driver posts each call from the frame with its envelope: it names callMessage, callEnvelopeId and frame.evaluate', () => {
  const text = DRIVER();
  for (const name of ['callMessage(', 'callEnvelopeId(', 'frame.evaluate(']) assert.ok(text.includes(name), name);
});

test('the driver no longer says that no name is posted for the whole list', () => {
  assert.equal(DRIVER().includes('no name is posted'), false, 'the driver holds no whole-list NOT BUILT text');
});

test('the reads module exports none of the eight replaced names', () => {
  for (const name of ['MANAGER_ONLY_CALLS', 'expectedRecordedCalls', 'maxExpectedCalls', 'expectedCalls', 'replayEnvironment', 'REPLAY_COMMAND_QUERY', 'replayLine', 'recordExitCode']) {
    assert.equal(new RegExp(`\\b${name}\\b`).test(MODULE()), false, `the reads module does not name ${name}`);
  }
});

const FIXTURE_A = JSON.stringify({ calls: {
  getDashboard: { answer: {} },
  seatsView: { topKeys: ['a'] },
  listRows: { rowKeys: ['x'], shape: 'array of rows' },
  updateSettings: { inputs: { a: 1 } },
} });
const FIXTURE_B = JSON.stringify({ calls: {
  getDashboard: { answer: {} },
  x: { rowKeys: ['y'], shape: 'object' },
} });

const STUDIO_PATH = '/tmp/studio-answers.json';
const R10 = ['addProject', 'answerEditorUpdate', 'brainConnect', 'brainProbe', 'conversationModels', 'discoverWorkspaceProjects', 'experienceVerb', 'fieldSetSilence', 'getServicesInventory', 'importWorkspaceProjects', 'permissionsView', 'renameProject', 'renameWorkspace', 'savePermissions', 'scanFolderForProjects', 'seatChange', 'seatConfigApply', 'seatConfigSave', 'setProjectWorkspace', 'setWorkspaceDebuggable', 'setWorkspaceMaxHeap', 'setWorkspacePlansFolder', 'startRuntime', 'updateSettings'];

test('C5d f1c: callsToPost of updateSettings, getDashboard and deleteWorkspace (studio skipped) posts the first two in file order and skips deleteWorkspace with the studio path and its line', () => {
  const studio = ['{', '  "updateSettings": {},', '  "getDashboard": {},', '  "deleteWorkspace": { "skipped": "studio" }', '}'].join('\n');
  const fixtureU = JSON.stringify({ calls: { updateSettings: { inputs: { input: { theme: 'dark' } } } } });
  const fixtureG = JSON.stringify({ calls: { getDashboard: { answer: {} } } });
  const result = reads.callsToPost(studio, STUDIO_PATH, [fixtureU, fixtureG], '/fx', { updateSettings: ['input'] });
  assert.deepEqual(result.post, ['updateSettings', 'getDashboard']);
  assert.deepEqual(result.skipped.map((entry) => entry.name), ['deleteWorkspace']);
  assert.equal(result.skipped[0].reason, `the studio answers file marks it skipped (${STUDIO_PATH}:4)`);
});

test('C5d f1c: argsFromFixtures gives updateSettings its one input and seatChange its seat and change, in key order', () => {
  const fixtureU = JSON.stringify({ calls: { updateSettings: { inputs: { input: { theme: 'dark' } } } } });
  const fixtureS = JSON.stringify({ calls: { seatChange: { inputs: { change: { x: 1 }, seat: 'architect' } } } });
  assert.deepEqual(reads.argsFromFixtures('updateSettings', [fixtureU], { updateSettings: ['input'] }), [{ theme: 'dark' }]);
  assert.deepEqual(reads.argsFromFixtures('seatChange', [fixtureS], { seatChange: ['seat', 'change'] }), ['architect', { x: 1 }]);
});

test('C5d f1c: callsToPost posts all 24 R10 names in studio order when a sample fixture holds each one inputs-only, and skips none', () => {
  const studio = JSON.stringify(Object.fromEntries(R10.map((name) => [name, {}])));
  const fixture = JSON.stringify({ calls: Object.fromEntries(R10.map((name) => [name, { inputs: {} }])) });
  const result = reads.callsToPost(studio, STUDIO_PATH, [fixture], '/fx', { seatChange: ['seat', 'change'] });
  assert.deepEqual(result.post, R10);
  assert.deepEqual(result.skipped, []);
});

test('C5d f1c: a name no fixture holds that has parameters is skipped naming the folder and the keys; a name with no fixture and no parameters is posted with no arguments', () => {
  const studio = JSON.stringify({ ghostWithKeys: {}, ghostNoKeys: {} });
  const result = reads.callsToPost(studio, STUDIO_PATH, [], '/fx/sample', { ghostWithKeys: ['a', 'b'] });
  assert.deepEqual(result.post, ['ghostNoKeys']);
  assert.deepEqual(result.skipped, [{ name: 'ghostWithKeys', reason: 'no entry for ghostWithKeys in any fixture file of /fx/sample; its parameters a, b need arguments' }]);
  assert.deepEqual(reads.argsFromFixtures('ghostNoKeys', [], {}), []);
});

test('C5d f1c: skippedLine of x and why is SKIPPED x (why); noteExtraLine of two names and of none give the note and the empty text', () => {
  assert.equal(reads.skippedLine('x', 'why'), 'SKIPPED x (why)');
  assert.equal(reads.noteExtraLine(['editorTheme', 'startupProblem']), 'NOTE extra editorTheme, startupProblem');
  assert.equal(reads.noteExtraLine([]), '');
});

test('C5d f1: missingDiagLine gives no reply for undefined and for blank text, collapses whitespace, and cuts a 400-character text at 300', () => {
  assert.equal(reads.missingDiagLine('x', undefined), 'DIAG screens-record-missing x: no reply');
  assert.equal(reads.missingDiagLine('x', '   '), 'DIAG screens-record-missing x: no reply');
  assert.equal(reads.missingDiagLine('x', 'a \n  b'), 'DIAG screens-record-missing x: a b');
  assert.equal(reads.missingDiagLine('x', 'y'.repeat(400)), `DIAG screens-record-missing x: ${'y'.repeat(300)}`);
});

test('C5d f1: compareLine of a comparison whose only difference is extra editorTheme and startupProblem is not a FAIL line, and its exit code is 0', () => {
  const comparison = reads.dispatchComparison('a\n', JSON.stringify({ a: { ok: true }, editorTheme: { ok: true }, startupProblem: { ok: true } }));
  const line = reads.compareLine(comparison, '');
  assert.ok(line.startsWith('READ screens-record: ok'), line);
  assert.equal(reads.compareExitCode({ ran: true, comparison, errorText: '' }), 0);
});

test('C5d f1c: the driver names callsToPost, skippedLine, noteExtraLine, missingDiagLine and callMs, and holds replayMs: 30000, quietMs: 10000 and callMs: 4000, but no replayMs: 90000', () => {
  const text = DRIVER();
  for (const name of ['callsToPost', 'skippedLine', 'noteExtraLine', 'missingDiagLine', 'callMs']) {
    assert.ok(text.includes(name), `the driver names ${name}`);
  }
  assert.ok(text.includes('replayMs: 30000'), 'replayMs: 30000');
  assert.ok(text.includes('quietMs: 10000'), 'quietMs: 10000');
  assert.ok(text.includes('callMs: 4000'), 'callMs: 4000');
  assert.equal(text.includes('replayMs: 90000'), false, 'no replayMs: 90000');
});

test('C5d f1c: the posting loop awaits the reply per call: awaitReply( stands after callMessage( and before dispatched.push in the loop body', () => {
  const text = DRIVER();
  const start = text.indexOf('for (const [index, name] of names.entries()) {');
  const end = text.indexOf('dispatched.push(name);', start);
  assert.ok(start !== -1 && end !== -1, 'the posting loop');
  const body = text.slice(start, end);
  const post = body.indexOf('callMessage(');
  const wait = body.indexOf('await awaitReply(');
  assert.ok(post !== -1 && wait > post, `callMessage at ${post}, awaitReply at ${wait}`);
});

test('C5d f1: the driver still names callMessage and callEnvelopeId and writes dispatched.txt', () => {
  const text = DRIVER();
  for (const name of ['callMessage', 'callEnvelopeId', 'dispatched.txt']) {
    assert.ok(text.includes(name), `the driver names ${name}`);
  }
});

test('C5d f1c: the worst-case row sum screensMs + loadMs + 55 x callMs + replayMs, parsed from the driver, is 288000, and with the fixed startMs and settleMs stays under 300000', () => {
  const text = DRIVER();
  const value = (key) => {
    const match = new RegExp(`${key}:\\s*(\\d+)`).exec(text);
    assert.ok(match, `the driver holds ${key}`);
    return Number(match[1]);
  };
  const worst = value('screensMs') + value('loadMs') + 55 * value('callMs') + value('replayMs');
  assert.equal(worst, 288000);
  assert.ok(worst + value('startMs') + value('settleMs') < 300000, `worst ${worst}`);
});

test('C5e g3: the driver text no longer contains window.parent.postMessage (the content frame is its own parent, main.js lines 219-220)', () => {
  assert.equal(DRIVER().includes('window.parent.postMessage'), false, 'the driver posts from the content frame');
});

test('C5e g3: the driver names parentFrame() and postScript, the outer frame it posts from', () => {
  const text = DRIVER();
  assert.ok(text.includes('parentFrame()'), 'parentFrame()');
  assert.ok(text.includes('postScript'), 'postScript');
});

test('C5e g3: postScript outer posts with window.postMessage(message, \'*\') and names no window.parent', () => {
  const text = reads.postScript('outer');
  assert.ok(text.includes("window.postMessage(message, '*')"), text);
  assert.equal(text.includes('window.parent'), false, text);
});

test('C5e g3: postScript main posts the target envelope with channel onmessage and target webviewId', () => {
  const text = reads.postScript('main');
  assert.ok(text.includes("channel: 'onmessage'"), text);
  assert.ok(text.includes('target: webviewId'), text);
});

test('C5e g3: postScript of an unknown route throws', () => {
  assert.equal(typeof reads.postScript, 'function', 'postScript is exported');
  assert.throws(() => reads.postScript('other'));
});

test('C5e g3: guard, passes before the change: callMessage of theme with no args is the onmessage command with the call as data', () => {
  assert.deepEqual(callMessage(1000000, 'theme', []), { command: 'onmessage', data: { type: 'call', id: 1000000, name: 'theme', args: [] } });
});
