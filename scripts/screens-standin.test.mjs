// Tests for scripts/screens-standin.mjs: the stand-in door and engine the screens page reads when no studio answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answersFor, startDoor, startEngine } from './screens-standin.mjs';

const script = fileURLToPath(new URL('./screens-standin.mjs', import.meta.url));
const DOOR_CALLS = ['resolutionStatus', 'workflowView', 'engineVersions', 'getDashboard', 'updateSettings'];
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

/** Polls until `check` answers true, or fails after `ms`. */
async function waitFor(check, ms) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`not true within ${ms} ms`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const answerDir = join(tmpdir(), 'screens-standin-test-answers');

test('answersFor has a key for each of the 12 call names and no other', () => {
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
