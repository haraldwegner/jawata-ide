// Tests the pure readers of the C5 window check on sample values; no window, no process is started.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seatsListReading, seatRefusedReading, notBuiltLine, adapterReading, seatSwitchDiag, collapsed, SEAT_CHECKBOX_SELECTOR, standInReadiness, seatsTabReading, BRAIN_REFUSAL_REASON } from './s10p-reads.mjs';
import * as served from './s10p-reads.mjs';
import { workflowRefusalReading, WORKFLOW_REFUSAL_REASONS } from './s10p-reads.mjs';
import { workflowBoxesReading, workflowFailLine } from './s10p-reads.mjs';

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

// C5g f1: the served mode. The door file is the serve file's doorUrl and doorKey; the driver's text names the served mode and prints no value.
const DRIVER_TEXT = () => readFileSync(join(dirname(fileURLToPath(import.meta.url)), 's10p-check.mjs'), 'utf8');

test('C5g f1: doorFileReading of a serve text with doorUrl and doorKey is ok, and its parse holds url and key', () => {
  const r = served.doorFileReading(JSON.stringify({ doorUrl: 'http://127.0.0.1:2222', doorKey: 'door-key-value' }));
  assert.equal(r.ok, true);
  const parsed = JSON.parse(r.text);
  assert.equal(parsed.url, 'http://127.0.0.1:2222');
  assert.equal(parsed.key, 'door-key-value');
});

test('C5g f1: doorFileReading with no doorKey is not ok, names doorKey, and shows no door value', () => {
  const r = served.doorFileReading(JSON.stringify({ doorUrl: 'http://127.0.0.1:2222' }));
  assert.equal(r.ok, false);
  assert.ok(r.why.includes('doorKey'), r.why);
  assert.equal(r.why.includes('http://127.0.0.1:2222'), false, r.why);
});

test('C5g f1: doorFileReading of text that is not JSON is not ok', () => {
  assert.equal(served.doorFileReading('not json').ok, false);
});

test('C5g f1: doorFileReading with a numeric doorUrl is not ok and names doorUrl', () => {
  const r = served.doorFileReading(JSON.stringify({ doorUrl: 5, doorKey: 'k' }));
  assert.equal(r.ok, false);
  assert.ok(r.why.includes('doorUrl'), r.why);
});

test('C5g f1: servedRefusalLine gives the exact line for a short call and answer', () => {
  assert.equal(served.servedRefusalLine({ call: 'seatChange pm', answer: 'Seats pm On' }), 'READ seats-refused-reason: NO REFUSAL POSSIBLE seatChange pm -> Seats pm On');
});

test('C5g f1: servedRefusalLine collapses newlines and runs of spaces in the call and the answer', () => {
  assert.equal(served.servedRefusalLine({ call: 'seatChange   pm\nOn', answer: 'a  b\n c' }), 'READ seats-refused-reason: NO REFUSAL POSSIBLE seatChange pm On -> a b c');
});

test('C5g f1: servedRefusalLine cuts a 300-character answer to 200 characters', () => {
  const line = served.servedRefusalLine({ call: 'c', answer: 'x'.repeat(300) });
  assert.ok(line.endsWith(` -> ${'x'.repeat(200)}`), line);
});

test('C5g f1: SERVED_SEAT_NAMES is pm, developer and tester', () => {
  assert.deepEqual(served.SERVED_SEAT_NAMES, ['pm', 'developer', 'tester']);
});

test('C5g f1: the window driver names S10P_SERVED, doorFileReading, serveReading, seatNamesReading, engineScreensCall, servedRefusalLine and studio-door.json', () => {
  const text = DRIVER_TEXT();
  for (const name of ['S10P_SERVED', 'doorFileReading', 'serveReading', 'seatNamesReading', 'engineScreensCall', 'servedRefusalLine', 'studio-door.json']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('C5g f1: the window driver prints no serve value: no say or console.log line names engineToken, doorKey or JAWATA_KEY', () => {
  const printing = DRIVER_TEXT().split('\n').filter((line) => /(say|console\.log)\(/.test(line));
  for (const line of printing) {
    assert.equal(/engineToken|doorKey|JAWATA_KEY/.test(line), false, line);
  }
});

test('C5g f1: the window driver prints no running engine when the serve file is missing', () => {
  assert.ok(DRIVER_TEXT().includes('no running engine'), 'the driver does not print no running engine');
});

test('the window driver prints the tab labels and the stand-in pid when the Seats tab reading fails', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, 's10p-check.mjs'), 'utf8');
  assert.ok(text.includes('DIAG tab-labels'), 'the driver does not print DIAG tab-labels');
  assert.ok(text.includes('DIAG standin-pid'), 'the driver does not print DIAG standin-pid');
});

// C5g f1b: the real engine's seats read through the studio door, and one brain change the engine refuses.
const SEAT_VIEW = { seats: [{ name: 'pm', brain: 'claude-code' }, { name: 'developer', brain: 'claude-code' }] };
const REFUSED_TEXT = "brain 'c5g-no-such-brain' is not offered by the registry (known: claude-code)";

test('C5g f1b: seatNamesReading of two seats is ok with their names', () => {
  const r = served.seatNamesReading({ seats: [{ name: 'pm' }, { name: 'developer' }] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.names, ['pm', 'developer']);
});

test('C5g f1b: seatNamesReading of an empty seat array is not ok', () => {
  assert.equal(served.seatNamesReading({ seats: [] }).ok, false);
});

test('C5g f1b: seatNamesReading of null is not ok', () => {
  assert.equal(served.seatNamesReading(null).ok, false);
});

test('C5g f1b: seatBrainOf gives the seat brain, or an empty text for an unknown seat', () => {
  assert.equal(served.seatBrainOf(SEAT_VIEW, 'pm'), 'claude-code');
  assert.equal(served.seatBrainOf(SEAT_VIEW, 'nobody'), '');
});

test('C5h f1: blankBrainChange gives the seatChange params that name no brain', () => {
  assert.deepEqual(served.blankBrainChange('pm'), { seat: 'pm', change: { setting: 'brain', brain: '', model: null } });
});

const NO_BRAIN = 'A brain change names no brain.';

test('C5h f1: engineRefusalReading of status 202 with the engine error and an unchanged brain reads ok with that text', () => {
  assert.equal(
    served.engineRefusalReading({ reply: { status: 202, error: NO_BRAIN }, brainBefore: 'claude-code', brainAfter: 'claude-code', secrets: [] }),
    `READ seats-engine-refusal: ok ${NO_BRAIN}`,
  );
});

test('C5h f1: engineRefusalReading reads FAIL when a result came back', () => {
  assert.match(served.engineRefusalReading({ reply: { status: 202, result: {}, error: NO_BRAIN }, brainBefore: 'a', brainAfter: 'a', secrets: [] }), /^READ seats-engine-refusal: FAIL /);
});

test('C5h f1: engineRefusalReading reads FAIL when the same text is given but the brain changed', () => {
  assert.match(served.engineRefusalReading({ reply: { status: 202, error: NO_BRAIN }, brainBefore: 'a', brainAfter: 'b', secrets: [] }), /^READ seats-engine-refusal: FAIL /);
});

test('C5h f1: engineRefusalReading reads FAIL for status 401', () => {
  assert.match(served.engineRefusalReading({ reply: { status: 401, error: NO_BRAIN }, brainBefore: 'a', brainAfter: 'a', secrets: [] }), /^READ seats-engine-refusal: FAIL /);
});

test('C5h f1: engineRefusalReading reads FAIL for an error that says does not answer', () => {
  assert.match(served.engineRefusalReading({ reply: { status: 202, error: 'the engine does not answer' }, brainBefore: 'a', brainAfter: 'a', secrets: [] }), /^READ seats-engine-refusal: FAIL /);
});

test('C5h f1: engineRefusalReading replaces a secret inside the error text by <redacted>', () => {
  const line = served.engineRefusalReading({ reply: { status: 202, error: `${NO_BRAIN} key=sekret-value` }, brainBefore: 'a', brainAfter: 'a', secrets: ['sekret-value'] });
  assert.equal(line.includes('sekret-value'), false, line);
  assert.ok(line.includes('<redacted>'), line);
});

// C5h f1: the engine's screens route: the SSE framing, the request text and the answer by id.
test('C5h f1: sseFramesOf cuts two complete frames and leaves an incomplete third in rest', () => {
  const text = 'event: message\ndata: {"id":1}\n\ndata: {"id":2}\n\ndata: {"id":3';
  const out = served.sseFramesOf(text);
  assert.equal(out.frames.length, 2);
  assert.equal(out.frames[1].data, '{"id":2}');
  assert.equal(out.rest, 'data: {"id":3');
});

test('C5h f1: screensRequestText gives JSON with jsonrpc 2.0, the id, the method and the params', () => {
  assert.deepEqual(JSON.parse(served.screensRequestText(7, 'seatsView', {})), { jsonrpc: '2.0', id: 7, method: 'seatsView', params: {} });
});

test('C5h f1: screensAnswerOf finds the result of id 1, the error message of an error frame, and undefined for a missing id', () => {
  const frames = [
    { event: 'message', data: JSON.stringify({ jsonrpc: '2.0', id: 1, result: { a: 1 } }) },
    { event: 'message', data: JSON.stringify({ id: 2, error: { message: NO_BRAIN } }) },
  ];
  assert.deepEqual(served.screensAnswerOf(frames, 1), { ok: true, result: { a: 1 } });
  assert.deepEqual(served.screensAnswerOf(frames, 2), { ok: false, error: NO_BRAIN });
  assert.equal(served.screensAnswerOf(frames, 9), undefined);
});

// C5h f1: the relay program and its settings (the stand-in of the studio command).
test('C5h f1: handoffIdOf of one folder is the SHA-256 hex of that folder, and of two folders is the hash of them sorted and joined by a newline', async () => {
  const { createHash } = await import('node:crypto');
  const hex = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
  assert.equal(served.handoffIdOf(['/a']), hex('/a'));
  assert.equal(served.handoffIdOf(['/b', '/a']), hex('/a\n/b'));
});

test('C5h f1: servedHandoffText of a serve text with both values is ready with url, key and the folders', () => {
  const serveText = JSON.stringify({ engineUrl: 'http://127.0.0.1:1111', engineToken: 'tok-value' });
  const r = served.servedHandoffText({ serveText, folders: ['/a'] });
  assert.equal(r.ok, true);
  const parsed = JSON.parse(r.text);
  assert.equal(parsed.state, 'ready');
  assert.equal(parsed.url, 'http://127.0.0.1:1111');
  assert.equal(parsed.key, 'tok-value');
  assert.deepEqual(parsed.folders, ['/a']);
});

test('C5h f1: servedHandoffText without engineToken is not ok and its why holds no value', () => {
  const r = served.servedHandoffText({ serveText: JSON.stringify({ engineUrl: 'http://127.0.0.1:1111' }), folders: ['/a'] });
  assert.equal(r.ok, false);
  assert.equal(r.why.includes('http://127.0.0.1:1111'), false, r.why);
});

// C5h f1b: the answer's url is the origin of the engine address, so the extension's own paths do not double.
test('C5h f1b: servedHandoffText of an engineUrl with a path writes only its origin as url', () => {
  const serveText = JSON.stringify({ engineUrl: 'http://127.0.0.1:4242/screens', engineToken: 'tok-value' });
  const r = served.servedHandoffText({ serveText, folders: ['/a'] });
  assert.equal(r.ok, true);
  assert.equal(JSON.parse(r.text).url, 'http://127.0.0.1:4242');
});

test('C5h f1b: servedHandoffText of an engineUrl that is already an origin writes the same url', () => {
  const serveText = JSON.stringify({ engineUrl: 'http://127.0.0.1:4242', engineToken: 'tok-value' });
  const r = served.servedHandoffText({ serveText, folders: ['/a'] });
  assert.equal(r.ok, true);
  assert.equal(JSON.parse(r.text).url, 'http://127.0.0.1:4242');
});

test('C5h f1b: servedHandoffText of an engineUrl that is not an address is not ok and its why holds neither the text nor the token', () => {
  const serveText = JSON.stringify({ engineUrl: 'not an address', engineToken: 'tok-value' });
  const r = served.servedHandoffText({ serveText, folders: ['/a'] });
  assert.equal(r.ok, false);
  assert.equal(r.why.includes('not an address'), false, r.why);
  assert.equal(r.why.includes('tok-value'), false, r.why);
});

test('C5h f1b: servedHandoffText keeps the engineToken of the serve text as key when the engineUrl has a path', () => {
  const serveText = JSON.stringify({ engineUrl: 'http://127.0.0.1:4242/screens', engineToken: 'tok-value' });
  const r = served.servedHandoffText({ serveText, folders: ['/a'] });
  assert.equal(JSON.parse(r.text).key, 'tok-value');
});

test('C5h f1: servedStudioSettings gives the command, the three args in order, the handoff folder and the agent env', () => {
  const s = served.servedStudioSettings({ handoffDir: '/h', nodePath: '/usr/bin/node', relayPath: '/r.mjs', servePath: '/s.json', serve: { engineUrl: 'U', engineToken: 'T' } });
  const studio = s.jawataChat.studio;
  assert.equal(typeof studio.command, 'string');
  assert.ok(studio.command.length > 0);
  assert.deepEqual(studio.args, ['/r.mjs', '/h', '/s.json']);
  assert.equal(studio.handoffDir, '/h');
  assert.deepEqual(s.jawataChat.agent.env, { JAWATA_URL: 'U', JAWATA_KEY: 'T' });
});

test('C5h f1: the relay program imports handoffIdOf and servedHandoffText and prints no engineToken or doorKey', () => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 's10p-served-studio.mjs'), 'utf8');
  assert.ok(text.includes('handoffIdOf') && text.includes('servedHandoffText'), 'the relay does not name the readers');
  assert.equal(/console\.log\([^)]*(engineToken|doorKey)/.test(text), false);
});

test('C5g f1b: the window driver names seatNamesReading, engineScreensCall, engineRefusalReading, blankBrainChange and seatChange', () => {
  const text = DRIVER_TEXT();
  for (const name of ['seatNamesReading', 'engineScreensCall', 'engineRefusalReading', 'blankBrainChange', 'seatChange']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('C5g f1b: the window driver no longer passes SERVED_SEAT_NAMES to seatsListReading', () => {
  assert.equal(DRIVER_TEXT().includes('SERVED ? SERVED_SEAT_NAMES'), false, 'the driver still takes the seat names from SERVED_SEAT_NAMES');
});

test('C5g f1b: the window driver prints the NOTE seats-engine-refusal line', () => {
  assert.ok(DRIVER_TEXT().includes('NOTE seats-engine-refusal is a second reading, labelled as such: a direct engine call on the screens route (seatChange, a Brain change that names no brain), not a page action'));
});

// C5h f1: the driver uses the relay settings and the engine's screens route, and prints no value of the serve file.
test('C5h f1: the window driver names servedStudioSettings, engineScreensCall, blankBrainChange, screensRequestText and engineMs', () => {
  const text = DRIVER_TEXT();
  for (const name of ['servedStudioSettings', 'engineScreensCall', 'blankBrainChange', 'screensRequestText', 'engineMs']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('C5h f1: the window driver names no doorCall and no SERVED_SEAT_NAMES', () => {
  const text = DRIVER_TEXT();
  assert.equal(text.includes('doorCall'), false, 'the driver still names doorCall');
  assert.equal(text.includes('SERVED_SEAT_NAMES'), false, 'the driver still names SERVED_SEAT_NAMES');
});

test('C5h f1: no printing line of the driver names the engine token or the engine URL outside the secrets list', () => {
  const printing = DRIVER_TEXT().split('\n').filter((line) => /(say|console\.log)\(/.test(line));
  for (const line of printing) {
    assert.equal(/engineToken|serve\.engineUrl/.test(line), false, line);
  }
});

// C5n dev 3: the Workflow tab's own refusal reading (the page draws the engine's refusal of a drop the page made).
const REVIEWER_TEXT = "the engine would refuse this tree: developer: it is a reviewer and its file lists 'rename_symbol', a tool that changes code, but only a worker may hold one";

test('C5n dev 5: a drawn reviewer refusal holding all three reasons reads ok with the drawn text', () => {
  const line = workflowRefusalReading({ drawn: [REVIEWER_TEXT] });
  assert.equal(line, `READ seats-refused-reason: ok ${REVIEWER_TEXT.slice(0, 300)}`);
});

test('C5n dev 3: a drawn text with only the tree refusal and no cycle reads FAIL with its first 160 characters', () => {
  const drawn = ["the engine would refuse this tree: developer: its parent 'x' is no seat"];
  assert.equal(
    workflowRefusalReading({ drawn }),
    `READ seats-refused-reason: FAIL ${collapsed(drawn[0], 160)}`,
  );
});

test('C5n dev 3: a drawn text of 400 characters gives a FAIL line whose drawn part is exactly 160 characters', () => {
  const line = workflowRefusalReading({ drawn: ['x'.repeat(400)] });
  assert.equal(line, `READ seats-refused-reason: FAIL ${'x'.repeat(160)}`);
});

test('C5n dev 5: an empty drawn array reads FAIL nothing was drawn in a screen-error element', () => {
  assert.equal(
    workflowRefusalReading({ drawn: [] }),
    'READ seats-refused-reason: FAIL nothing was drawn in a screen-error element',
  );
});

test('C5n dev 3: a drawn text with newlines and double spaces is matched after folding the whitespace', () => {
  const drawn = ["the engine would refuse this tree:\n  developer: it is a reviewer and its file lists 'rename_symbol',\n a tool that changes code, but only a worker may hold one"];
  const line = workflowRefusalReading({ drawn });
  assert.equal(line, `READ seats-refused-reason: ok ${REVIEWER_TEXT.slice(0, 300)}`);
});

test('C5n dev 5: WORKFLOW_REFUSAL_REASONS holds the three texts of the developer reviewer refusal', () => {
  assert.deepEqual(WORKFLOW_REFUSAL_REASONS, [
    'the engine would refuse this tree',
    "developer: it is a reviewer and its file lists '",
    'a tool that changes code, but only a worker may hold one',
  ]);
});

// C5n dev 3: the served branch reads the Workflow tab's own refusal, and keeps the direct engine line.
test('C5n dev 5: the driver names workflowRefusalReading and the direct READ seats-engine-refusal line', () => {
  const text = DRIVER_TEXT();
  for (const name of ['workflowRefusalReading', 'READ seats-engine-refusal']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('C5n dev 3: the driver holds none of seatsPageRefusalReading, seatsPostFailedLine, postScript( and callMessage(', () => {
  const text = DRIVER_TEXT();
  for (const gone of ['seatsPageRefusalReading', 'seatsPostFailedLine', 'postScript(', 'callMessage(']) {
    assert.equal(text.includes(gone), false, `the driver still names ${gone}`);
  }
});

test('C5n dev 3: the reads module exports neither seatsPageRefusalReading nor seatsPostFailedLine', () => {
  assert.equal('seatsPageRefusalReading' in served, false);
  assert.equal('seatsPostFailedLine' in served, false);
});

// C5n: the page's own refusal reading (the page draws the refusal of a seat change the page sent) and the post-failed line.
test('C5n: BRAIN_REFUSAL_REASON is the engine reason text', () => {
  assert.equal(BRAIN_REFUSAL_REASON, 'A brain change names no brain.');
});

test('C5n: the driver no longer says no seat control is clicked', () => {
  assert.equal(DRIVER_TEXT().includes('no seat control is clicked'), false);
});

test("C5n: the driver keeps the direct engine call of seatChange", () => {
  assert.ok(DRIVER_TEXT().includes("engineScreensCall('seatChange'"));
});

// C5n dev 4: the Workflow tab's seat boxes are waited for, and a failed step says which boxes and error texts the page drew.
test('C5n dev 4: boxes with pm and developer among them are ready, with no missing name', () => {
  assert.deepEqual(
    workflowBoxesReading({ boxNames: ['main', 'pm', 'developer'], want: ['pm', 'developer'] }),
    { ready: true, missing: [] },
  );
});

test('C5n dev 4: boxes without pm and developer are not ready, and both names are missing in the order of want', () => {
  assert.deepEqual(
    workflowBoxesReading({ boxNames: ['main', 'architect'], want: ['pm', 'developer'] }),
    { ready: false, missing: ['pm', 'developer'] },
  );
});

test('C5n dev 4: no boxes at all is not ready, and every wanted name is missing', () => {
  assert.deepEqual(
    workflowBoxesReading({ boxNames: [], want: ['pm', 'developer'] }),
    { ready: false, missing: ['pm', 'developer'] },
  );
});

test('C5n dev 4: boxes with pm but no developer are not ready, and developer is the one missing', () => {
  assert.deepEqual(
    workflowBoxesReading({ boxNames: ['main', 'pm'], want: ['pm', 'developer'] }),
    { ready: false, missing: ['developer'] },
  );
});

test('C5n dev 5: workflowFailLine puts the frame text in the line, and says none for an empty frame text', () => {
  assert.equal(
    workflowFailLine({ what: 'the developer box was not found', frameText: 'Workflow main architect' }),
    "READ seats-refused-reason: FAIL the developer box was not found; the Workflow tab's frame text: Workflow main architect",
  );
  assert.equal(
    workflowFailLine({ what: 'w', frameText: '' }),
    "READ seats-refused-reason: FAIL w; the Workflow tab's frame text: none",
  );
});

test('C5n dev 5: workflowFailLine cuts the frame text to exactly 300 characters', () => {
  const line = workflowFailLine({ what: 'w', frameText: 'x'.repeat(400) });
  assert.equal(line, `READ seats-refused-reason: FAIL w; the Workflow tab's frame text: ${'x'.repeat(300)}`);
});

test('C5n dev 5: workflowFailLine folds the whitespace of the frame text and names no seat boxes or error texts', () => {
  const line = workflowFailLine({ what: 'w', frameText: 'Error:\n  the  door\n\tlost' });
  assert.equal(line, "READ seats-refused-reason: FAIL w; the Workflow tab's frame text: Error: the door lost");
  assert.equal(line.includes('seat boxes'), false, line);
  assert.equal(line.includes('error texts'), false, line);
});

test('C5n dev 4: the driver names workflowBoxesReading, workflowFailLine and the fail picture s10p-workflow-fail.png', () => {
  const text = DRIVER_TEXT();
  for (const name of ['workflowBoxesReading', 'workflowFailLine', 's10p-workflow-fail.png']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('C5n dev 4: the driver holds no old failWith wording, the Workflow tab reads', () => {
  assert.equal(DRIVER_TEXT().includes(', the Workflow tab reads '), false);
});

// C5n dev 5 (instruction 2): the Workflow tab's refusal is read through the React page's own role button, not a drag.
test('C5n dev 5: the driver names the React page selectors .wf-box, .wf-name, .wf-role, .screen-error and .wf-frame', () => {
  const text = DRIVER_TEXT();
  for (const name of ['.wf-box', '.wf-name', '.wf-role', '.screen-error', '.wf-frame']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('C5n dev 5: the driver holds no .project-error, no querySelector of .n and no dragstart', () => {
  const text = DRIVER_TEXT();
  assert.equal(text.includes('.project-error'), false, 'the driver still names .project-error');
  assert.equal(text.includes("querySelector('.n')"), false, "the driver still names querySelector('.n')");
  assert.equal(text.includes("'dragstart'"), false, 'the driver still names dragstart');
});

test('C5n dev 5: the driver clicks the developer role button with a real click', () => {
  assert.ok(DRIVER_TEXT().includes('roleButton.click()'), 'the driver does not click the role button');
});

test('C5n dev 5: the driver names the two role button failure texts and the developer box failure', () => {
  const text = DRIVER_TEXT();
  for (const name of [
    'the developer role button was not found',
    'the developer role button is disabled (the seat has no seat file, or the page is locked)',
    'the developer box was not found',
  ]) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('C5n dev 5: the driver waits for the developer box alone, before the role button click', () => {
  const text = DRIVER_TEXT();
  assert.ok(text.includes("want: ['developer']"), 'the driver does not wait for the developer box alone');
  assert.ok(text.indexOf('workflowBoxesReading(') < text.indexOf('roleButton.click()'), 'the box is not waited for before the click');
});

test('C5n dev 5: the driver prints the PICTURE line before the FAIL line in failWith', () => {
  const text = DRIVER_TEXT();
  const failWith = text.indexOf('const failWith');
  const picture = text.indexOf('say(`PICTURE ${shotFail}`)', failWith);
  const fail = text.indexOf('workflowFailLine({ what, frameText })', failWith);
  assert.ok(failWith !== -1 && picture !== -1 && fail !== -1, 'failWith does not print a picture and then a FAIL line');
  assert.ok(picture < fail, 'the PICTURE line does not come before the FAIL line');
});
