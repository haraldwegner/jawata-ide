// Tests for scripts/screens-standin.mjs: the stand-in door and engine the screens page reads when no studio answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EDITOR_PROMPT_MARKER, answersFor, doorAnswersOf, handoffTextOf, startDoor, startEngine } from './screens-standin.mjs';

const script = fileURLToPath(new URL('./screens-standin.mjs', import.meta.url));
const DOOR_CALLS = ['resolutionStatus', 'workflowView', 'engineVersions', 'getDashboard', 'updateSettings', 'editorUpdatePrompts'];
const ENGINE_CALLS = ['knowledgeStatus', 'experienceVerb', 'fieldStatus', 'seatsView', 'brainsStatus', 'conversationBrains', 'conversationModels'];

const SETTINGS_REQUIRED = [
  'version', 'updatePolicy', 'autoCheckForUpdates', 'dataRoot', 'globalRuntimeSource', 'useSystemTray', 'autostartOnBoot',
  'mcpClientPaths', 'mcpMergeMode', 'mcpBackupBeforeWrite', 'deployTargets', 'releaseRepo', 'autoSeedOnDeploy',
  'experienceStoreMode', 'memoryRoots', 'backupRetention', 'experienceBackupDepth', 'experienceStoriesDir',
];
const DASHBOARD_REQUIRED = [
  'bootstrap', 'settings', 'releaseStatus', 'projects', 'runtimeStatuses', 'servicesInventory',
  'workspaceRuntimeSettings', 'eclipseWorkspaces',
];
const SEATS_VIEW_REQUIRED = [
  'seats', 'errors', 'acpBrains', 'missingAdapters', 'configurations', 'current', 'changed', 'ownTexts', 'nothingDeployed',
];
const SEAT_ROW_REQUIRED = [
  'name', 'command', 'pipeline', 'purpose', 'about', 'tools', 'fires', 'brain', 'model', 'limit', 'runsInAgent', 'enabled',
  'deployable', 'customised', 'editsFiles',
];
const WORKFLOW_VIEW_REQUIRED = ['rows', 'places', 'refusals', 'errors', 'nothingDeployed'];
const WORKFLOW_ROW_REQUIRED = ['name', 'command', 'parent', 'role', 'escalatesTo', 'signed', 'placed', 'noPlaceReason', 'noFile'];
const FIELD_STATUS_REQUIRED = [
  'utilization', 'channels', 'deadChannels', 'legitimatelyQuietChannels', 'silenceLogsRead', 'workspaces', 'badge',
  'canary', 'canaryHealth', 'store', 'recall',
];
const KNOWLEDGE_REQUIRED = ['workspace', 'url', 'reachable'];
const RESOLUTION_REQUIRED = ['workspace', 'url', 'reachable', 'projects', 'projectCount', 'healthy'];

/** The names in `names` the object does not hold. */
function missing(object, names) {
  return names.filter((name) => !(object !== null && typeof object === 'object' && Object.prototype.hasOwnProperty.call(object, name)));
}

/** Sends one request and answers its status and body text. */
function request(url, { method = 'GET', key, body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { 'content-type': 'application/json' };
    if (key !== undefined) headers.authorization = `Bearer ${key}`;
    const req = http.request(url, { method, headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, text }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

/** Opens the engine's event stream, runs `trigger`, and answers the first `data:` frame the stream receives. */
function firstFrameAfter(streamUrl, key, trigger) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.destroy();
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, new Error('no data frame within 5 seconds')), 5000);
    const req = http.get(streamUrl, { headers: { authorization: `Bearer ${key}` } }, (res) => {
      let buffer = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        buffer += chunk;
        const match = /^data: (.*)$/m.exec(buffer);
        if (match !== null) finish(resolve, JSON.parse(match[1]));
      });
      res.on('error', () => {});
      trigger().catch((error) => finish(reject, error));
    });
    req.on('error', (error) => finish(reject, error));
  });
}

/** Opens a door's event stream, runs `trigger` once the stream answers, and answers the text received once `marker` is in it. */
function streamTextUntil(streamUrl, key, marker, trigger) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let text = '';
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.destroy();
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, new Error(`no "${marker}" within 5 seconds; got ${JSON.stringify(text)}`)), 5000);
    const req = http.get(streamUrl, { headers: { authorization: `Bearer ${key}` } }, (res) => {
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        text += chunk;
        if (text.includes(marker)) finish(resolve, text);
      });
      res.on('error', () => {});
      Promise.resolve().then(trigger).catch((error) => finish(reject, error));
    });
    req.on('error', (error) => finish(reject, error));
  });
}

/** Polls until `check` answers true, or fails after `ms`. */
async function waitFor(check, ms) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`not true within ${ms} ms`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const answerDir = join(tmpdir(), 'screens-standin-test-answers');

test('answersFor has a key for each of the 13 call names (12 plus editorUpdatePrompts) and no other', () => {
  const answers = answersFor(answerDir);
  assert.deepEqual(Object.keys(answers).sort(), [...DOOR_CALLS, ...ENGINE_CALLS].sort());
});

test('the getDashboard answer holds every ManagerSettings field the type requires, and the ManagerDashboard fields', () => {
  const dashboard = answersFor(answerDir).getDashboard;
  assert.deepEqual(missing(dashboard, DASHBOARD_REQUIRED), []);
  assert.deepEqual(missing(dashboard.settings, SETTINGS_REQUIRED), []);
});

test('the seatsView answer holds the SeatsView fields, and each seat row the SeatRow fields', () => {
  const view = answersFor(answerDir).seatsView;
  assert.deepEqual(missing(view, SEATS_VIEW_REQUIRED), []);
  assert.ok(view.seats.length >= 1, 'the Seats tab needs at least one row to show content');
  for (const row of view.seats) assert.deepEqual(missing(row, SEAT_ROW_REQUIRED), []);
});

test('the workflowView answer holds the WorkflowView fields, and each row the WorkflowRow fields', () => {
  const view = answersFor(answerDir).workflowView;
  assert.deepEqual(missing(view, WORKFLOW_VIEW_REQUIRED), []);
  assert.ok(view.rows.length >= 1, 'the Workflow tab needs at least one row to show content');
  for (const row of view.rows) assert.deepEqual(missing(row, WORKFLOW_ROW_REQUIRED), []);
});

test('the fieldStatus answer holds every FieldStatus field', () => {
  assert.deepEqual(missing(answersFor(answerDir).fieldStatus, FIELD_STATUS_REQUIRED), []);
});

test('the knowledgeStatus and resolutionStatus answers hold the fields of their types', () => {
  const answers = answersFor(answerDir);
  assert.deepEqual(missing(answers.knowledgeStatus, KNOWLEDGE_REQUIRED), []);
  assert.deepEqual(missing(answers.resolutionStatus, RESOLUTION_REQUIRED), []);
});

// Memory.tsx line 133 casts knowledgeStatus to MemoryStatus; memory-model.ts (memoryView, line 129) reads status.mode and stats.store.file,
// stats.store.bytes and stats.total, and throws on a null stats.
test('the knowledgeStatus answer holds a string mode and a stats object with store (file string, bytes number) and total number', () => {
  const status = answersFor(answerDir).knowledgeStatus;
  assert.equal(typeof status.mode, 'string');
  assert.equal(typeof status.stats, 'object');
  assert.notEqual(status.stats, null);
  assert.equal(typeof status.stats.store, 'object');
  assert.equal(typeof status.stats.store.file, 'string');
  assert.equal(typeof status.stats.store.bytes, 'number');
  assert.equal(typeof status.stats.total, 'number');
});

// Reporting.tsx line 30 casts fieldStatus to FieldStatus; reporting-model.ts reportingView (line 101) reads pile.shapes (array),
// pile.silenced (boolean), store.health (string) and store.millis (number, StoreReading at line 17).
test('the fieldStatus answer holds pile (shapes array, silenced boolean) and store (health string, millis number)', () => {
  const status = answersFor(answerDir).fieldStatus;
  assert.equal(typeof status.pile, 'object');
  assert.ok(Array.isArray(status.pile.shapes));
  assert.equal(typeof status.pile.silenced, 'boolean');
  assert.equal(typeof status.store, 'object');
  assert.equal(typeof status.store.health, 'string');
  assert.equal(typeof status.store.millis, 'number');
});

// The calls Memory and Reporting make when they mount: Memory.tsx lines 133 (knowledgeStatus) and 261-262 (experienceVerb list);
// Reporting.tsx lines 30 (fieldStatus) and 51 (resolutionStatus).
test('every call Memory and Reporting make at mount has an answer in answersFor', () => {
  const answers = answersFor(answerDir);
  for (const name of ['knowledgeStatus', 'experienceVerb', 'fieldStatus', 'resolutionStatus']) {
    assert.ok(Object.prototype.hasOwnProperty.call(answers, name), `no answer for ${name}`);
  }
});

test('the started door answers getDashboard with ok for the right key and refuses a wrong key with 401', async () => {
  const key = 'door-right-key';
  const door = await startDoor({ key, answers: answersFor(answerDir) });
  try {
    const right = await request(`${door.url}/call/getDashboard`, { method: 'POST', key, body: '[]' });
    assert.equal(right.status, 200);
    assert.ok(JSON.parse(right.text).ok.settings, 'the ok answer carries the settings');
    const wrong = await request(`${door.url}/call/getDashboard`, { method: 'POST', key: 'not-the-key', body: '[]' });
    assert.equal(wrong.status, 401);
  } finally {
    await door.close();
  }
});

test('the started engine answers an unknown method with a JSON-RPC error on its event stream', async () => {
  const key = 'engine-key';
  const engine = await startEngine({ key, answers: answersFor(answerDir) });
  try {
    const conn = 'test-conn';
    const frame = await firstFrameAfter(`${engine.url}/screens/events?conn=${conn}`, key, () => request(
      `${engine.url}/screens?conn=${conn}`,
      { method: 'POST', key, body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'noSuchMethod' }) },
    ));
    assert.equal(frame.jsonrpc, '2.0');
    assert.equal(frame.id, 7);
    assert.equal(typeof frame.error.code, 'number');
    assert.equal(frame.result, undefined);
  } finally {
    await engine.close();
  }
});

test('the started process writes stand-in.pid holding its own pid into the handoff folder', async () => {
  const handoff = mkdtempSync(join(tmpdir(), 'screens-standin-test-'));
  const child = spawn(process.execPath, [script, handoff, 'none'], { stdio: 'ignore' });
  try {
    const pidFile = join(handoff, 'stand-in.pid');
    await waitFor(() => existsSync(pidFile), 10000);
    assert.equal(readFileSync(pidFile, 'utf8').trim(), String(child.pid));
  } finally {
    child.kill();
    rmSync(handoff, { recursive: true, force: true });
  }
});

// EngineBar.svelte line 35 draws the footer only when bar.summary is set; engineBar.ts lines 23 and 34 set it only from a row whose
// version is not null. The row type is EngineVersionRow (engineBar.ts lines 7-11): workspace, version, startedAt.
test('engineVersions holds one row with workspace and version strings and startedAt, so the engine bar draws', () => {
  const rows = answersFor(answerDir).engineVersions;
  assert.equal(rows.length, 1);
  const [row] = rows;
  assert.equal(typeof row.workspace, 'string');
  assert.equal(typeof row.version, 'string');
  assert.ok(Object.prototype.hasOwnProperty.call(row, 'startedAt'), 'the row names startedAt');
});

// EditorUpdatePrompt.svelte line 14 takes the first open prompt (editorPrompt.ts nextPrompt, line 30) and draws .editor-card (line 72)
// only when there is one. The prompt type is EditorUpdatePrompt (types.ts lines 771-782): id, workspace, existing, missing, elsewhere, folders.
test('editorUpdatePrompts holds one open prompt with its id, workspace and the four project and folder lists, so the card draws', () => {
  const prompts = answersFor(answerDir).editorUpdatePrompts;
  assert.equal(prompts.length, 1);
  const [prompt] = prompts;
  assert.equal(typeof prompt.id, 'string');
  assert.equal(typeof prompt.workspace, 'string');
  for (const name of ['existing', 'missing', 'elsewhere', 'folders']) {
    assert.ok(Array.isArray(prompt[name]), `${name} is a list`);
  }
});

test('doorAnswersOf gives exactly the six door names, with the same editorUpdatePrompts and engineVersions as answersFor', () => {
  const answers = answersFor(answerDir);
  const door = doorAnswersOf(answers);
  assert.deepEqual(Object.keys(door).sort(), ['editorUpdatePrompts', 'engineVersions', 'getDashboard', 'resolutionStatus', 'updateSettings', 'workflowView'].sort());
  assert.deepEqual(door.editorUpdatePrompts(), answers.editorUpdatePrompts);
  assert.deepEqual(door.engineVersions, answers.engineVersions);
});

test('the started door answers editorUpdatePrompts and engineVersions with ok, and answerEditorUpdate with an err', async () => {
  const key = 'door-j-key';
  const answers = answersFor(answerDir);
  const door = await startDoor({ key, answers: doorAnswersOf(answers) });
  try {
    const prompts = await request(`${door.url}/call/editorUpdatePrompts`, { method: 'POST', key, body: '[]' });
    assert.deepEqual(JSON.parse(prompts.text).ok, answers.editorUpdatePrompts);
    const rows = await request(`${door.url}/call/engineVersions`, { method: 'POST', key, body: '[]' });
    assert.deepEqual(JSON.parse(rows.text).ok, answers.engineVersions);
    const write = await request(`${door.url}/call/answerEditorUpdate`, { method: 'POST', key, body: '["x",true]' });
    const parsed = JSON.parse(write.text);
    assert.equal(Object.prototype.hasOwnProperty.call(parsed, 'ok'), false);
    assert.equal(typeof parsed.err, 'string');
  } finally {
    await door.close();
  }
});

test('answersFor holds no answer named answerEditorUpdate: the stand-in never answers the question', () => {
  assert.equal(Object.prototype.hasOwnProperty.call(answersFor(answerDir), 'answerEditorUpdate'), false);
});

test('a door started with the prompt off answers editorUpdatePrompts with [] until the flag turns on, then the prompt list', async () => {
  const key = 'door-prompt-key';
  const answers = answersFor(answerDir);
  let on = false;
  const door = await startDoor({ key, answers: doorAnswersOf(answers, () => on) });
  try {
    const before = await request(`${door.url}/call/editorUpdatePrompts`, { method: 'POST', key, body: '[]' });
    assert.deepEqual(JSON.parse(before.text).ok, []);
    on = true;
    const after = await request(`${door.url}/call/editorUpdatePrompts`, { method: 'POST', key, body: '[]' });
    assert.deepEqual(JSON.parse(after.text).ok, answers.editorUpdatePrompts);
  } finally {
    await door.close();
  }
});

test('door notify writes the event name and the JSON payload to an open events stream', async () => {
  const key = 'door-notify-key';
  const door = await startDoor({ key, answers: doorAnswersOf(answersFor(answerDir)) });
  try {
    const text = await streamTextUntil(`${door.url}/events`, key, 'data: {}', () => door.notify('jawata://editor-prompts-changed', {}));
    assert.ok(text.includes('event: jawata://editor-prompts-changed'), text);
    assert.ok(text.includes('data: {}'), text);
  } finally {
    await door.close();
  }
});

test('EDITOR_PROMPT_MARKER is the name of the file that turns the editor prompt on', () => {
  assert.equal(EDITOR_PROMPT_MARKER, 'editor-prompt.on');
});

test('answersFor names one extra memory root under the handoff folder, so the memory view is not empty', () => {
  const roots = answersFor(answerDir).getDashboard.settings.memoryRoots;
  assert.equal(roots.length, 1);
  assert.ok(roots[0].startsWith(answerDir), `${roots[0]} is not under ${answerDir}`);
  assert.ok(roots[0].includes('standin-'), `${roots[0]} does not name a stand-in root`);
});

test('handoffTextOf gives the handoff JSON with exactly folders, workspace, url, key, state and message', () => {
  const text = handoffTextOf({ folders: ['/a'], state: 'failed', message: 'x', workspace: '', url: '', key: '' });
  assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ['folders', 'key', 'message', 'state', 'url', 'workspace']);
});

test('handoffTextOf for state failed and message x parses to state failed and message x', () => {
  const parsed = JSON.parse(handoffTextOf({ folders: ['/a'], state: 'failed', message: 'x', workspace: '', url: '', key: '' }));
  assert.equal(parsed.state, 'failed');
  assert.equal(parsed.message, 'x');
});

test('screens-check.mjs starts a second app with the failed break and stops it by its own child2', () => {
  const text = readFileSync(new URL('./screens-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.split('spawn(').length - 1 >= 2, 'the driver holds a second spawn( call');
  assert.ok(text.includes("'failed'"), 'the driver passes the break name failed');
  assert.ok(text.includes('stopApp(child2'), 'the driver stops child2 with stopApp');
});

test('doorAnswersOf with no flag answers the prompt list at once, through its function value', () => {
  const answers = answersFor(answerDir);
  assert.deepEqual(doorAnswersOf(answers).editorUpdatePrompts(), answers.editorUpdatePrompts);
});
