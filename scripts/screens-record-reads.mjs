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

// The app settings that make the studio the serveStudio.mjs stand-in, as screens-check.mjs's screensSettings shapes them.
export function recordSettings(nodePath, serveStudioPath, servePath, handoffDir) {
  return { jawataChat: { studio: { command: nodePath, args: [serveStudioPath, handoffDir, servePath], handoffDir }, screens: true } };
}

// The parsed JSON object of a text, or null when the text is not a JSON object (an array, a scalar, null or not JSON).
function parsedObject(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
}

/** The keys of the JSON object in the studio answers text, in file order; [] for anything that is not a JSON object. */
export function callNamesOf(studioText) {
  const object = parsedObject(studioText);
  return object === null ? [] : Object.keys(object);
}

/**
 * The comparison of the names the driver dispatched with the names the recorder wrote. dispatched: the trimmed non-empty lines
 * of dispatchedText in order. recorded: the sorted keys of the answers object ([] when answersText is not a JSON object).
 * missing: the sorted dispatched names not recorded. extra: the sorted recorded names not dispatched.
 */
export function dispatchComparison(dispatchedText, answersText) {
  const dispatched = dispatchedText.split('\n').map((line) => line.trim()).filter((line) => line !== '');
  const recorded = callNamesOf(answersText).sort();
  const missing = dispatched.filter((name) => !recorded.includes(name)).sort();
  const extra = recorded.filter((name) => !dispatched.includes(name));
  return { dispatched, recorded, missing, extra };
}

/**
 * The READ line of a dispatch comparison: the error text first; then the no-call line when nothing was dispatched; then the
 * missing and extra names, each part after a `;`; else the ok line with the counts.
 */
export function compareLine(comparison, errorText) {
  if (errorText) return `READ screens-record: FAIL the replay failed: ${errorText}`;
  if (comparison.dispatched.length === 0) return 'READ screens-record: FAIL no call was dispatched';
  const parts = [];
  if (comparison.missing.length > 0) parts.push(` missing ${comparison.missing.join(', ')}`);
  if (comparison.extra.length > 0) parts.push(` extra ${comparison.extra.join(', ')}`);
  if (parts.length > 0) return `READ screens-record: FAIL${parts.join(';')}`;
  return `READ screens-record: ok ${comparison.recorded.length} calls recorded, ${comparison.dispatched.length} dispatched`;
}

/**
 * The message of one call as the webview's preload sends it into its parent frame: the host's listener (webview.js:520, :528) takes
 * `{ target, channel, data }`, adds nothing, and hands `data` on when `channel` is `onmessage` (webview.js:60). This returns the
 * channel and the data; the driver adds `target`, the id of the webview (webview.js:188). `data` is the call the page's bridge reads
 * (screensBridge.ts:28-37, :100-110): `{ type: 'call', id, name, args }`.
 */
export function callMessage(id, name, args) {
  return { channel: 'onmessage', data: { type: 'call', id, name, args } };
}

/** The id of the call at position `index` in the studio's list: 1000000 plus the index, so no id collides with the page's own, which count from 1 (packages/vscode/src/webview/screens.ts, `let nextId = 1`). */
export function callEnvelopeId(index) {
  return 1000000 + index;
}

/** The process exit code: 2 when the window did not run; 0 only when the compare line is the ok line; else 1. */
export function compareExitCode({ ran, comparison, errorText }) {
  if (!ran) return 2;
  return compareLine(comparison, errorText).startsWith('READ screens-record: ok') ? 0 : 1;
}
