// Stand-in studio for the screens page: a door and an engine on loopback that answer the calls the page reads when no studio
// answers, so the tabs show their content instead of "Loading settings..." or an error. A proof stand-in only; it is never shipped.
// Usage: node scripts/screens-standin.mjs <handoffDir> <none> [--editor-folder <folder> ...]
//   argv[2] the handoff folder: studio-door.json, <handoffId>.json and stand-in.pid are written there and nowhere else.
//   argv[3] the break name the chat's standInStudio.mjs took (none | door-refuses | engine-off). Only 'none' is accepted here:
//           both stand-ins run; the other two are not built.
// Keys are random per start and are never printed or logged. The process ends by itself after 600 seconds.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Reads a request body as text. */
function readBody(req) {
  return new Promise((resolveBody, reject) => {
    let text = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { text += chunk; });
    req.on('end', () => resolveBody(text));
    req.on('error', reject);
  });
}

/** True when the request carries `Authorization: Bearer <key>`. */
function keyed(req, key) {
  return req.headers.authorization === `Bearer ${key}`;
}

/** Listens on 127.0.0.1 at a free port; answers the url and a close that drops every open connection. */
function listen(handler) {
  return new Promise((resolveListen, reject) => {
    const server = http.createServer(handler);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolveListen({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => {
          server.close(() => done());
          server.closeAllConnections();
        }),
      });
    });
  });
}

/** The name of the file in the handoff folder that turns the editor-update prompt on; the check writes it, the stand-in polls for it. */
export const EDITOR_PROMPT_MARKER = 'editor-prompt.on';

/**
 * Starts a stand-in door: POST /call/<name> answers 200 with {ok: value} for a name the answers map holds and {err} for any other;
 * it answers 401 without `Authorization: Bearer <key>`. A value that is a function is called on each request to give that answer.
 * GET /events opens a stream; notify(eventName, payload) writes an `event:` frame with the JSON payload to every open stream.
 * @param options.key the key the door checks in the Bearer header
 * @param options.answers a map from a call name to the value (or the function giving the value) that call answers
 * @returns a promise of the door's base url, a close function and notify
 */
export async function startDoor({ key, answers }) {
  const streams = new Set();
  const door = await listen(async (req, res) => {
    if (!keyed(req, key)) {
      res.writeHead(401, { 'content-type': 'text/plain' });
      res.end('refused');
      return;
    }
    if (req.method === 'GET' && req.url === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      streams.add(res);
      req.on('close', () => streams.delete(res));
      res.write(': keep-alive\n\n');
      return;
    }
    const match = /^\/call\/([^/?]+)/.exec(req.url ?? '');
    if (req.method === 'POST' && match !== null) {
      const name = decodeURIComponent(match[1]);
      await readBody(req);
      res.writeHead(200, { 'content-type': 'application/json' });
      if (Object.prototype.hasOwnProperty.call(answers, name)) {
        const answer = answers[name];
        res.end(JSON.stringify({ ok: typeof answer === 'function' ? answer() : answer }));
      } else {
        res.end(JSON.stringify({ err: `the stand-in door has no answer for ${name}` }));
      }
      return;
    }
    res.writeHead(404);
    res.end();
  });
  return {
    ...door,
    notify(eventName, payload) {
      for (const res of streams) res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    },
  };
}

/**
 * Starts a stand-in engine: POST /screens?conn=<id> takes a JSON-RPC request, checks the Bearer key (401 without it), answers 202,
 * then sends the answer as a `data:` frame on every open GET /screens/events?conn=<id> stream. A method the answers map does not
 * hold answers a JSON-RPC error.
 * @param options.key the key the engine checks in the Bearer header
 * @param options.answers a map from a method name to the result that method answers
 * @returns a promise of the engine's base url and a close function
 */
export function startEngine({ key, answers }) {
  const streams = new Map();
  return listen(async (req, res) => {
    if (!keyed(req, key)) {
      res.writeHead(401, { 'content-type': 'text/plain' });
      res.end('refused');
      return;
    }
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const conn = url.searchParams.get('conn') ?? '';
    if (req.method === 'GET' && url.pathname === '/screens/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      res.write(': keep-alive\n\n');
      const open = streams.get(conn) ?? new Set();
      open.add(res);
      streams.set(conn, open);
      req.on('close', () => open.delete(res));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/screens') {
      const text = await readBody(req);
      let rpc;
      try {
        rpc = JSON.parse(text);
      } catch {
        res.writeHead(400);
        res.end();
        return;
      }
      res.writeHead(202);
      res.end();
      const reply = Object.prototype.hasOwnProperty.call(answers, rpc.method)
        ? { jsonrpc: '2.0', id: rpc.id, result: answers[rpc.method] }
        : { jsonrpc: '2.0', id: rpc.id, error: { code: -32601, message: `the stand-in engine has no answer for ${rpc.method}` } };
      for (const open of streams.get(conn) ?? []) {
        open.write(`data: ${JSON.stringify(reply)}\n\n`);
      }
      return;
    }
    res.writeHead(404);
    res.end();
  });
}

/**
 * The answers of the thirteen calls the screens page makes, keyed by call name. Door calls: resolutionStatus, workflowView,
 * engineVersions, getDashboard, updateSettings, editorUpdatePrompts. Engine calls: knowledgeStatus, experienceVerb, fieldStatus, seatsView,
 * brainsStatus, conversationBrains, conversationModels. Pure: it writes nothing.
 * @param handoffDir the handoff folder, used only to name a project path inside it
 */
export function answersFor(handoffDir) {
  const settings = {
    version: 1,
    updatePolicy: 'manual',
    autoCheckForUpdates: false,
    manualFallbackJarPath: null,
    dataRoot: join(handoffDir, 'standin-data'),
    globalRuntimeSource: 'release',
    useSystemTray: false,
    autostartOnBoot: false,
    mcpClientPaths: {},
    mcpMergeMode: 'merge',
    mcpBackupBeforeWrite: true,
    deployTargets: {},
    releaseRepo: 'standin/none',
    lastReleaseCheck: null,
    lastSeenLatestVersion: null,
    autoSeedOnDeploy: false,
    experienceStoreMode: 'memory',
    memoryRoots: [join(handoffDir, 'standin-memory-root')],
    backupRetention: 1,
    experienceBackupDepth: null,
    experienceStoriesDir: null,
  };
  const seatRow = {
    name: 'standin-seat',
    command: null,
    pipeline: false,
    purpose: 'stand-in seat',
    about: 'a stand-in seat for the proof',
    tools: [],
    fires: '',
    brain: 'claude-code',
    model: null,
    limit: null,
    runsInAgent: false,
    enabled: true,
    deployable: false,
    customised: false,
    editsFiles: false,
  };
  const workflowRow = {
    name: 'standin-seat',
    command: null,
    parent: 'standin-root',
    role: 'stand-in',
    escalatesTo: null,
    signed: null,
    placed: true,
    noPlaceReason: null,
    noFile: false,
  };
  return {
    // Door
    getDashboard: {
      bootstrap: {},
      settings,
      releaseStatus: { kind: 'none', updateAvailable: false, detail: '' },
      projects: [{ id: 'standin-project', name: 'standin-door-marker', projectPath: join(handoffDir, 'standin-project'), workspaceName: 'standin-workspace' }],
      runtimeStatuses: {},
      servicesInventory: {},
      workspaceRuntimeSettings: [],
      eclipseWorkspaces: [],
    },
    updateSettings: null,
    resolutionStatus: {
      workspace: 'standin-workspace', url: '', reachable: true, projects: [], projectCount: 0, healthy: true, warning: null, error: null,
    },
    workflowView: { rows: [workflowRow], places: ['standin-root'], refusals: [], errors: [], nothingDeployed: false },
    // EngineBar.svelte draws its footer from engineBar.ts: one row with a version is enough (the version is the stand-in's own).
    engineVersions: [{ workspace: 'standin-workspace', version: 'standin-version', startedAt: null }],
    // EditorUpdatePrompt.svelte draws .editor-card for the first open prompt (editorPrompt.ts nextPrompt): one open question. The stand-in
    // never answers it (no answerEditorUpdate), so the driver can read the card but never press its buttons.
    editorUpdatePrompts: [{
      id: 'standin-editor',
      workspace: 'standin-workspace',
      existing: ['standin-existing-project'],
      missing: ['standin-missing-project'],
      elsewhere: [],
      folders: ['standin-folder'],
    }],
    // Engine
    knowledgeStatus: {
      workspace: 'standin-workspace',
      url: '',
      reachable: true,
      error: null,
      mode: 'memory',
      stats: {
        total: 0,
        store: { file: 'standin-store', bytes: 0 },
        by_lane: {},
        catalogue: { byNamespace: {}, cures: { declared: 0, unresolved: 0 } },
        describing: { describedPerBundle: {}, lostBookkeepingWrites: 0, describedAreas: [] },
      },
    },
    experienceVerb: [],
    fieldStatus: {
      utilization: {},
      channels: [],
      deadChannels: [],
      legitimatelyQuietChannels: [],
      silenceLogsRead: [],
      workspaces: [],
      badge: 0,
      canary: [],
      canaryHealth: {},
      store: { health: 'unknown', millis: 0 },
      pile: { shapes: [], silenced: false },
      recall: {},
    },
    seatsView: {
      seats: [seatRow],
      errors: [],
      acpBrains: [],
      missingAdapters: [],
      configurations: ['standin-engine-marker'],
      current: 'standin-engine-marker',
      changed: false,
      ownTexts: [],
      nothingDeployed: false,
    },
    brainsStatus: [],
    conversationBrains: [],
    conversationModels: [],
  };
}

/**
 * The six names the door answers: the five the screens page reads from the manager and the editor-update question. Nothing else:
 * no answer for a write call (answerEditorUpdate or any other) is ever given.
 * @param answers the map answersFor returns
 */
export function doorAnswersOf(answers, isPromptOn = () => true) {
  return {
    getDashboard: answers.getDashboard,
    updateSettings: answers.updateSettings,
    resolutionStatus: answers.resolutionStatus,
    workflowView: answers.workflowView,
    engineVersions: answers.engineVersions,
    editorUpdatePrompts: () => (isPromptOn() ? answers.editorUpdatePrompts : []),
  };
}

/** The lowercase hex SHA-256 of the folder strings sorted by their UTF-8 bytes and joined with one newline (as studio.ts's handoffId). */
function handoffId(list) {
  const sorted = list.map((f) => Buffer.from(f, 'utf8')).sort(Buffer.compare);
  const joined = Buffer.concat(sorted.flatMap((b, i) => (i === 0 ? [b] : [Buffer.from('\n'), b])));
  return createHash('sha256').update(joined).digest('hex');
}

/** The handoff file's text: the fields studio.ts's handoffOfText reads, in the one shape the ready and the failed modes both write. */
export function handoffTextOf({ folders, state, message, workspace, url, key }) {
  return JSON.stringify({ folders, workspace, url, key, state, message });
}

/** Starts the door and the engine, writes the handoff files, and ends after 600 seconds. */
async function main(argv) {
  const [handoffDir, breakName, ...rest] = argv;
  const folders = [];
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--editor-folder' && rest[i + 1] !== undefined) folders.push(rest[i + 1]);
  }
  if (!handoffDir || (breakName !== 'none' && breakName !== 'failed')) {
    console.error('usage: screens-standin.mjs <handoffDir> none [--editor-folder <folder> ...] | <handoffDir> failed <message> [--editor-folder <folder> ...]');
    process.exit(2);
  }
  mkdirSync(handoffDir, { recursive: true });
  if (breakName === 'failed') {
    // The failed break: no door and no engine; the handoff names the failure, and the process ends after 600 seconds.
    writeFileSync(join(handoffDir, `${handoffId(folders)}.json`), handoffTextOf({ folders, state: 'failed', message: rest[0] ?? '', workspace: '', url: '', key: '' }));
    writeFileSync(join(handoffDir, 'stand-in.pid'), String(process.pid));
    setTimeout(() => process.exit(0), 600000);
    return;
  }
  const answers = answersFor(handoffDir);
  const doorKey = randomBytes(24).toString('hex');
  const engineKey = randomBytes(24).toString('hex');
  const promptState = { on: false };
  const door = await startDoor({ key: doorKey, answers: doorAnswersOf(answers, () => promptState.on) });
  const engine = await startEngine({ key: engineKey, answers: { knowledgeStatus: answers.knowledgeStatus, experienceVerb: answers.experienceVerb, fieldStatus: answers.fieldStatus, seatsView: answers.seatsView, brainsStatus: answers.brainsStatus, conversationBrains: answers.conversationBrains, conversationModels: answers.conversationModels } });
  writeFileSync(join(handoffDir, 'studio-door.json'), JSON.stringify({ url: door.url, key: doorKey }));
  writeFileSync(join(handoffDir, `${handoffId(folders)}.json`), handoffTextOf({ folders, workspace: 'standin-workspace', url: engine.url, key: engineKey, state: 'ready', message: '' }));
  writeFileSync(join(handoffDir, 'stand-in.pid'), String(process.pid));
  // The check writes EDITOR_PROMPT_MARKER when it reaches the editor prompt: then the page is told to read the prompt again.
  const promptPoll = setInterval(() => {
    if (!promptState.on && existsSync(join(handoffDir, EDITOR_PROMPT_MARKER))) {
      promptState.on = true;
      door.notify('jawata://editor-prompts-changed', {});
    }
  }, 300);
  promptPoll.unref();
  setTimeout(async () => {
    clearInterval(promptPoll);
    await door.close();
    await engine.close();
    process.exit(0);
  }, 600000);
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await main(process.argv.slice(2));
}
