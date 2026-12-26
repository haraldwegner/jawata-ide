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

// The process exit code: 2 when the window did not run, 0 when it ran and recorded calls, else 1.
export function recordExitCode({ ran, calls }) {
  if (!ran) return 2;
  return calls > 0 ? 0 : 1;
}

// The app settings that make the studio the serveStudio.mjs stand-in, as screens-check.mjs's screensSettings shapes them.
export function recordSettings(nodePath, serveStudioPath, servePath, handoffDir) {
  return { jawataChat: { studio: { command: nodePath, args: [serveStudioPath, handoffDir, servePath], handoffDir }, screens: true } };
}
