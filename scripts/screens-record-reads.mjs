// Pure readers of the screens recorder (screens-record-check.mjs). No file, no process, no imports: the driver passes the texts in.

const SERVE_FIELDS = ['engineUrl', 'engineToken', 'doorUrl', 'doorKey', 'workspace'];

// The reading of serve.json's text: ok with the parsed serve when all five fields are non-empty strings, else why.
export function serveReading(text) {
  let serve;
  try {
    serve = JSON.parse(text);
  } catch {
    return { ok: false, why: 'serve.json is not JSON' };
  }
  for (const field of SERVE_FIELDS) {
    if (typeof serve?.[field] !== 'string' || serve[field] === '') return { ok: false, why: `serve.json has no ${field}` };
  }
  return { ok: true, serve };
}

const NO_CALLS = { calls: 0, okCalls: 0, failedNames: [] };

// The summary of the answers file's text: its calls, the ok ones, and the names of the failed ones (sorted).
export function recordedReading(text) {
  if (typeof text !== 'string' || text.trim() === '') return NO_CALLS;
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return NO_CALLS;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return NO_CALLS;
  const keys = Object.keys(parsed);
  return {
    calls: keys.length,
    okCalls: keys.filter((key) => parsed[key]?.ok === true).length,
    failedNames: keys.filter((key) => parsed[key]?.ok === false).sort(),
  };
}

// The READ line of a summary from recordedReading.
export function recordLine(summary) {
  if (summary.calls > 0) return `READ screens-record: ok ${summary.calls} calls recorded (${summary.failedNames.length} failed)`;
  return 'READ screens-record: FAIL the answers file holds no calls';
}

// The process exit code: 2 when the window did not run; with an expected count, 0 only when the calls equal it and it is above 0; without one, 0 when calls were recorded, else 1.
export function recordExitCode({ ran, calls, expected }) {
  if (!ran) return 2;
  if (typeof expected === 'number') return calls === expected && expected > 0 ? 0 : 1;
  return calls > 0 ? 0 : 1;
}

// The count of calls the studio answers hold: the keys of a JSON object, 0 for anything else.
export function expectedCalls(studioText) {
  let parsed;
  try {
    parsed = JSON.parse(studioText);
  } catch {
    return 0;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
  return Object.keys(parsed).length;
}

// The environment entries of the replay, the plugins folder handed to the app as THEIA_PLUGINS.
export function replayEnvironment({ out, module, studio, fixtures, pluginsFolder }) {
  return {
    JAWATA_SCREENS_REPLAY_OUT: out,
    JAWATA_SCREENS_REPLAY_MODULE: module,
    JAWATA_SCREENS_REPLAY_STUDIO: studio,
    JAWATA_SCREENS_REPLAY_FIXTURES: fixtures,
    THEIA_PLUGINS: `local-dir:${pluginsFolder}`,
  };
}

// The palette text of the replay command.
export const REPLAY_COMMAND_QUERY = 'Jawata Replay: Run';

// The READ line of a replay: the error text first, then ok only when the calls equal a positive expected count.
export function replayLine(summary, expected, errorText) {
  if (errorText) return `READ screens-record: FAIL the replay failed: ${errorText}`;
  if (summary.calls === expected && expected > 0) {
    return `READ screens-record: ok ${summary.calls} calls recorded (${summary.failedNames.length} failed), ${expected} expected`;
  }
  return `READ screens-record: FAIL ${summary.calls} calls recorded, ${expected} expected`;
}

// The app settings that make the studio the serveStudio.mjs stand-in, as screens-check.mjs's screensSettings shapes them.
export function recordSettings(nodePath, serveStudioPath, servePath, handoffDir) {
  return { jawataChat: { studio: { command: nodePath, args: [serveStudioPath, handoffDir, servePath], handoffDir }, screens: true } };
}
