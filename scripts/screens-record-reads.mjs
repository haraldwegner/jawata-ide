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
  if (parts.length > 0) return `READ screens-record: FAIL${parts.join(';')}`;
  return `READ screens-record: ok ${comparison.recorded.length} calls recorded, ${comparison.dispatched.length} dispatched`;
}

/**
 * The message of one call as the content frame posts it to its parent: `{ command: 'onmessage', data }`, the shape the page's
 * acquireVsCodeApi().postMessage sends (pre/main.js:205). The outer frame's pre/host.js (lines 24-54) takes it from the child frame and
 * re-posts it with the webview id of its own location, so the driver adds no id. `data` is the call the page's bridge reads
 * (screensBridge.ts:28-37, :100-110): `{ type: 'call', id, name, args }`.
 */
export function callMessage(id, name, args) {
  return { command: 'onmessage', data: { type: 'call', id, name, args } };
}

/**
 * The names of the studio answers that are to be posted: the keys of the JSON object in the studio answers text, in file order, whose entry
 * holds no `skipped`. A non-object entry counts as holding none. [] for text that is not a JSON object.
 */
export function callNamesToPost(studioText) {
  const object = parsedObject(studioText);
  if (object === null) return [];
  return Object.keys(object).filter((name) => !Object.prototype.hasOwnProperty.call(object[name] ?? {}, 'skipped'));
}

/**
 * The key table of screensArgKeys.ts from its text: an object of name -> keys, read from each entry of the form `name: ['key', 'key']`
 * (an empty list for a call with no argument). Lines that are not such an entry are left out.
 */
export function screensArgKeysOf(tsText) {
  const keys = {};
  for (const line of tsText.split('\n')) {
    const entry = /^\s*([A-Za-z_][A-Za-z0-9_]*):\s*\[([^\]]*)\],?\s*$/.exec(line);
    if (entry) keys[entry[1]] = [...entry[2].matchAll(/'([^']*)'/g)].map((match) => match[1]);
  }
  return keys;
}

/**
 * The positional arguments of one call, as the old replay gave them (screensReplay.ts argsOf): the inputs of the call in the first
 * fixture text holding calls.<name> (the caller passes the texts in file-name order), in the order of argKeys[name], cut after the last
 * key the inputs hold. [] when no fixture holds the call.
 */
export function argsFromFixtures(name, fixtureTexts, argKeys) {
  let inputs = {};
  for (const text of fixtureTexts) {
    const parsed = parsedObject(text);
    const call = parsed?.calls?.[name];
    if (call) {
      inputs = call.inputs ?? {};
      break;
    }
  }
  const keys = argKeys[name] ?? [];
  let last = -1;
  keys.forEach((key, index) => {
    if (Object.prototype.hasOwnProperty.call(inputs, key)) last = index;
  });
  return keys.slice(0, last + 1).map((key) => inputs[key]);
}

/** The id of the call at position `index` in the studio's list: 1000000 plus the index, so no id collides with the page's own, which count from 1 (packages/vscode/src/webview/screens.ts, `let nextId = 1`). */
export function callEnvelopeId(index) {
  return 1000000 + index;
}

/**
 * The text of the function the driver evaluates to post one call envelope. Route 'outer': evaluated in the OUTER frame (the content frame's
 * parentFrame()), it posts to that frame's own window, so the relaying host.js sees the content frame's origin; the content frame is
 * sandboxed with allow-same-origin (pre/main.js line 543), so its origin is the outer's. Route 'main': evaluated in the main window with a
 * webview id, it posts the { target, channel, data } envelope that the webview element with that id delivers. Any other route throws.
 */
export function postScript(route) {
  if (route === 'outer') return "(message) => window.postMessage(message, '*')";
  if (route === 'main') return "(message, webviewId) => window.postMessage({ target: webviewId, channel: 'onmessage', data: message.data }, '*')";
  throw new Error(`no post route ${route}`);
}

/** The process exit code: 2 when the window did not run; 0 only when the compare line is the ok line; else 1. */
export function compareExitCode({ ran, comparison, errorText }) {
  if (!ran) return 2;
  return compareLine(comparison, errorText).startsWith('READ screens-record: ok') ? 0 : 1;
}

/**
 * Splits the studio's calls for the posting, in the studio's file order. `post` holds the names to post. `skipped` holds {name, reason}
 * for the others: a name whose studio entry holds `skipped` gives the reason `the studio answers file marks it skipped (<studioPath>:<line>)`,
 * the 1-based line of the name's key in studioText; a name no fixture file of fixtureFolder holds (no calls.<name> in any of fixtureTexts)
 * whose parameters argKeys[name] list gives `no entry for <name> in any fixture file of <folder>; its parameters <keys> need arguments`.
 * A name no fixture holds with no parameters is posted with no arguments. A text that is not a JSON object gives no calls.
 */
export function callsToPost(studioText, studioPath, fixtureTexts, fixtureFolder, argKeys) {
  const studio = parsedObject(studioText) ?? {};
  const lines = studioText.split('\n');
  const held = (name) => fixtureTexts.some((text) => {
    const calls = parsedObject(text)?.calls;
    return typeof calls === 'object' && calls !== null && Object.prototype.hasOwnProperty.call(calls, name);
  });
  const post = [];
  const skipped = [];
  for (const name of callNamesOf(studioText)) {
    const entry = studio[name];
    if (entry !== null && typeof entry === 'object' && Object.prototype.hasOwnProperty.call(entry, 'skipped')) {
      const line = lines.findIndex((text) => new RegExp(`"${name}"\\s*:`).test(text)) + 1;
      skipped.push({ name, reason: `the studio answers file marks it skipped (${studioPath}:${line})` });
    } else if (held(name) || (argKeys[name] ?? []).length === 0) {
      post.push(name);
    } else {
      skipped.push({ name, reason: `no entry for ${name} in any fixture file of ${fixtureFolder}; its parameters ${argKeys[name].join(', ')} need arguments` });
    }
  }
  return { post, skipped };
}

/** The line the driver prints for a call it does not post: the name and the reason it is not posted. */
export function skippedLine(name, reason) {
  return `SKIPPED ${name} (${reason})`;
}

/** The note line for the recorded calls the driver did not post, or the empty text when there are none. */
export function noteExtraLine(names) {
  return names.length > 0 ? `NOTE extra ${names.join(', ')}` : '';
}

/**
 * The diagnostic line for a posted call missing from the recording: the reply text with whitespace collapsed to single spaces and cut at
 * 300 characters; `no reply` when the text is undefined or blank.
 */
export function missingDiagLine(name, replyText) {
  const collapsed = typeof replyText === 'string' ? replyText.replace(/\s+/g, ' ').trim() : '';
  const shown = collapsed === '' ? 'no reply' : collapsed.slice(0, 300);
  return `DIAG screens-record-missing ${name}: ${shown}`;
}
