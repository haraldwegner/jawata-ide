// The pure readers of the C5 window check (s10p): they take the text a window shows and the values of the stand-in studio, and answer the READ lines.
// No file is read here, no process is started and no page is opened.
import { createHash } from 'node:crypto';

/** The checkbox of a seat line's On label in the Seats tab: the control that changes the seat's state. */
export const SEAT_CHECKBOX_SELECTOR = '.seat-on input[type="checkbox"]';

/**
 * The stand-in's readiness from the names in the handoff folder: up when stand-in.pid is there (the stand-in writes it when it is up);
 * waiting while there is no pid file and the limit has not passed; down at the limit, with the FAIL line naming the folder's entries
 * (`(nothing)` when it holds none).
 *
 * @param {{ entries: string[], waitedMs: number, limitMs: number }} input
 * @returns {{ state: 'up' } | { state: 'waiting' } | { state: 'down', line: string }}
 */
export function standInReadiness({ entries, waitedMs, limitMs }) {
  if (entries.includes('stand-in.pid')) return { state: 'up' };
  if (waitedMs < limitMs) return { state: 'waiting' };
  const held = entries.length === 0 ? '(nothing)' : entries.join(', ');
  return {
    state: 'down',
    line: `READ seats-engine-list: FAIL the stand-in studio did not start within ${limitMs} ms: the handoff folder holds ${held}`,
  };
}

/**
 * One poll of the Seats tab: done when the seat list reads ok, or when the limit has passed (then with the line that reads it);
 * else not done, and the poll goes on.
 *
 * @param {{ tabText: string, seatNames: string[], waitedMs: number, limitMs: number }} input
 * @returns {{ done: true, line: string } | { done: false }}
 */
export function seatsTabReading({ tabText, seatNames, waitedMs, limitMs }) {
  const line = seatsListReading({ tabText, seatNames });
  if (line === 'READ seats-engine-list: ok' || waitedMs >= limitMs) return { done: true, line };
  return { done: false };
}

/** The text cut to 160 characters, for a FAIL line that shows what the window read. */
function shown(text) {
  return text.slice(0, 160);
}

/**
 * The READ line of the seat list: ok when every seat name of the stand-in studio is a whole word of the Seats tab's text;
 * else FAIL naming the missing names and the text read. A name list that is empty is a FAIL too.
 *
 * @param {{ tabText: string, seatNames: string[] }} input
 * @returns {string}
 */
export function seatsListReading({ tabText, seatNames }) {
  if (seatNames.length === 0) {
    return `READ seats-engine-list: FAIL no seat names from the stand-in studio, it reads ${shown(tabText)}`;
  }
  const words = new Set(tabText.split(/[^A-Za-z0-9_-]+/));
  const missing = seatNames.filter((name) => !words.has(name));
  if (missing.length > 0) {
    return `READ seats-engine-list: FAIL the Seats tab lacks ${missing.join(', ')}, it reads ${shown(tabText)}`;
  }
  return 'READ seats-engine-list: ok';
}

/**
 * The READ line of the refused seat change: ok when the collapsed Seats tab text holds `<seatName>: ` and, later in the same
 * text, the engine's reason (the page draws `<seat name>: <error message>`); else FAIL naming the seat, the reason and the text
 * read. An empty reason is a FAIL.
 *
 * @param {{ tabText: string, reason: string, seatName: string }} input
 * @returns {string}
 */
export function seatRefusedReading({ tabText, reason, seatName }) {
  if (reason === '') {
    return `READ seats-refused-reason: FAIL no refusal reason was given, it reads ${shown(tabText)}`;
  }
  const text = collapsed(tabText, tabText.length);
  const want = collapsed(reason, reason.length);
  const at = text.indexOf(`${seatName}: `);
  if (at !== -1 && text.indexOf(want, at + seatName.length + 2) !== -1) {
    return 'READ seats-refused-reason: ok';
  }
  return `READ seats-refused-reason: FAIL no refusal of ${seatName} with the reason ${reason} is shown, the tab reads ${collapsed(tabText, 160)}`;
}

/**
 * The text with each whitespace run turned into one space, trimmed, and cut to `limit` characters.
 *
 * @param {string} text
 * @param {number} limit
 * @returns {string}
 */
export function collapsed(text, limit) {
  return text.replace(/\s+/g, ' ').trim().slice(0, limit);
}

/**
 * The DIAG lines for a seat checkbox that was not found: the first 600 characters of the seat line's HTML (collapsed), or a line
 * saying no seat line is in the frame, and the Seats tab's text (collapsed and trimmed). No line carries the FAIL marker.
 *
 * @param {{ lineHtml: string | null, tabText: string }} input
 * @returns {string[]}
 */
export function seatSwitchDiag({ lineHtml, tabText }) {
  const lineDiag = lineHtml === null
    ? 'DIAG seat-line: no .seat-line in the frame'
    : `DIAG seat-line: ${collapsed(lineHtml, 600)}`;
  return [lineDiag, `DIAG seats-tab-text: ${collapsed(tabText, 600)}`];
}

/**
 * The line for a clause that cannot be measured in a window from what was read: `NOT BUILT: <clause>: <cause>`.
 *
 * @param {string} clause
 * @param {string} cause
 * @returns {string}
 */
export function notBuiltLine(clause, cause) {
  return `NOT BUILT: ${clause}: ${cause}`;
}

/**
 * The READ line of the adapter suite: FAIL with the failing line when the output holds one (`N failing`), FAIL `no pass line`
 * when it holds no `N passing` line, else ok.
 *
 * @param {{ suiteOutput: string }} input
 * @returns {string}
 */
export function adapterReading({ suiteOutput }) {
  const lines = suiteOutput.split('\n');
  const failing = lines.find((line) => /\d+ failing/.test(line));
  if (failing !== undefined) {
    return `READ adapter-second-host: FAIL ${failing.trim()}`;
  }
  if (!lines.some((line) => /\d+ passing/.test(line))) {
    return 'READ adapter-second-host: FAIL no pass line';
  }
  return 'READ adapter-second-host: ok';
}

/**
 * The studio-door.json text of a served run, from the serve file's text: `{"url": doorUrl, "key": doorKey}`, the file the extension reads the
 * door from (screensManagerClient.ts doorFromFile). `why` names the missing or non-string field and never holds a value.
 *
 * @param {string} serveText the text of /tmp/c4-live/serve.json
 * @returns {{ ok: true, text: string } | { ok: false, why: string }}
 */
export function doorFileReading(serveText) {
  let parsed;
  try {
    parsed = JSON.parse(serveText);
  } catch {
    return { ok: false, why: 'the serve text is not JSON' };
  }
  if (parsed === null || typeof parsed !== 'object') {
    return { ok: false, why: 'the serve text is not a JSON object' };
  }
  if (typeof parsed.doorUrl !== 'string') {
    return { ok: false, why: 'doorUrl is missing or not a string' };
  }
  if (typeof parsed.doorKey !== 'string') {
    return { ok: false, why: 'doorKey is missing or not a string' };
  }
  return { ok: true, text: JSON.stringify({ url: parsed.doorUrl, key: parsed.doorKey }) };
}

/**
 * The READ line of a served run's refusal clause: the engine is not asked in a served run, so no refusal is made; the line gives the call
 * and the Seats tab text as read, both collapsed on whitespace, the answer cut to 200 characters.
 *
 * @param {{ call: string, answer: string }} input
 * @returns {string}
 */
export function servedRefusalLine({ call, answer }) {
  const flat = (text) => text.replace(/\s+/g, ' ').trim();
  return `READ seats-refused-reason: NO REFUSAL POSSIBLE ${flat(call)} -> ${flat(answer).slice(0, 200)}`;
}

/**
 * The seat names of the served run: the seats the real engine is expected to hold, read from the Seats tab in the served mode.
 */
export const SERVED_SEAT_NAMES = ['pm', 'developer', 'tester'];

/**
 * The seat names of the door's seatsView answer: ok with the names when `seats` is a non-empty array whose entries all have a string `name`;
 * else not ok, with why.
 *
 * @param {unknown} seatsViewAnswer the `ok` value of the door's seatsView call
 * @returns {{ ok: true, names: string[] } | { ok: false, why: string }}
 */
export function seatNamesReading(seatsViewAnswer) {
  const seats = seatsViewAnswer !== null && typeof seatsViewAnswer === 'object' ? seatsViewAnswer.seats : undefined;
  if (!Array.isArray(seats)) return { ok: false, why: 'the answer holds no seats array' };
  if (seats.length === 0) return { ok: false, why: 'the seats array is empty' };
  if (!seats.every((seat) => seat !== null && typeof seat === 'object' && typeof seat.name === 'string')) {
    return { ok: false, why: 'a seat has no string name' };
  }
  return { ok: true, names: seats.map((seat) => seat.name) };
}

/**
 * The brain the seat is stored with in the seatsView answer, or '' when the seat is not listed or has no string brain.
 *
 * @param {unknown} seatsViewAnswer
 * @param {string} seatName
 * @returns {string}
 */
export function seatBrainOf(seatsViewAnswer, seatName) {
  const seats = seatsViewAnswer !== null && typeof seatsViewAnswer === 'object' && Array.isArray(seatsViewAnswer.seats) ? seatsViewAnswer.seats : [];
  const seat = seats.find((entry) => entry !== null && typeof entry === 'object' && entry.name === seatName);
  return seat !== undefined && typeof seat.brain === 'string' ? seat.brain : '';
}

/**
 * The params of the engine's seatChange call that name no brain: a Brain change to the empty brain, which the engine refuses.
 *
 * @param {string} seatName
 * @returns {{ seat: string, change: { setting: string, brain: string, model: null } }}
 */
export function blankBrainChange(seatName) {
  return { seat: seatName, change: { setting: 'brain', brain: '', model: null } };
}

/**
 * The frames of a server-sent-events text: blocks end with a blank line, `data:` lines are joined by a newline, an `event:` line is
 * optional, and a trailing block with no blank line after it stays in `rest`. Same framing as screensTransport.ts sseFrames.
 *
 * @param {string | Buffer} buffer the text read so far
 * @returns {{ frames: { event: string | undefined, data: string }[], rest: string }}
 */
export function sseFramesOf(buffer) {
  const text = (typeof buffer === 'string' ? buffer : buffer.toString('utf8')).replace(/\r\n/g, '\n');
  const blocks = text.split('\n\n');
  const rest = blocks.pop();
  const frames = [];
  for (const block of blocks) {
    let event;
    const data = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    }
    if (data.length > 0) frames.push({ event, data: data.join('\n') });
  }
  return { frames, rest };
}

/**
 * The JSON-RPC request text for the engine's screens route: jsonrpc 2.0, the id, the method and the params.
 *
 * @param {number} id
 * @param {string} method
 * @param {unknown} params
 * @returns {string}
 */
export function screensRequestText(id, method, params) {
  return JSON.stringify({ jsonrpc: '2.0', id, method, params });
}

/**
 * The answer to the request with `id` among the frames: { ok, result } for a result, { ok: false, error } with the error message for
 * an error; undefined when no frame has that id. Frames whose data is not JSON are skipped.
 *
 * @param {{ data: string }[]} frames
 * @param {number} id
 * @returns {{ ok: true, result: unknown } | { ok: false, error: string } | undefined}
 */
export function screensAnswerOf(frames, id) {
  for (const frame of frames) {
    let message;
    try {
      message = JSON.parse(frame.data);
    } catch {
      continue;
    }
    if (message === null || typeof message !== 'object' || message.id !== id) continue;
    if ('error' in message) return { ok: false, error: String(message.error?.message ?? '') };
    if ('result' in message) return { ok: true, result: message.result };
  }
  return undefined;
}

/**
 * The handoff id of a folder list: the lowercase hex SHA-256 of the folder strings sorted by their UTF-8 bytes and joined by one newline
 * (the same as the stand-in's handoffId).
 *
 * @param {string[]} folders
 * @returns {string}
 */
export function handoffIdOf(folders) {
  const sorted = [...folders].sort((a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')));
  return createHash('sha256').update(sorted.join('\n'), 'utf8').digest('hex');
}

/**
 * The answer file of the served studio: ready, for the given folders, with the origin of the serve text's engine address
 * (scheme, host and port, no path) as url and its engineToken as key.
 * The origin is written and not the path, because the extension appends its own paths to url (/screens/events and /screens);
 * a path kept here would double them, and the engine answers 405 to the doubled address.
 * Not ok, with a why that holds no value, when the serve text is not JSON, holds no string engineUrl or engineToken,
 * or its engineUrl is not an address.
 *
 * @param {{ serveText: string, folders: string[] }} input
 * @returns {{ ok: true, text: string } | { ok: false, why: string }}
 */
export function servedHandoffText({ serveText, folders }) {
  let parsed;
  try {
    parsed = JSON.parse(serveText);
  } catch {
    return { ok: false, why: 'the serve text is not JSON' };
  }
  if (parsed === null || typeof parsed !== 'object' || typeof parsed.engineUrl !== 'string' || typeof parsed.engineToken !== 'string') {
    return { ok: false, why: 'engineUrl or engineToken is missing or not a string' };
  }
  let origin;
  try {
    origin = new URL(parsed.engineUrl).origin;
  } catch {
    return { ok: false, why: 'engineUrl does not parse as an address'};
  }
  if (origin === 'null') {
    return { ok: false, why: 'engineUrl does not parse as an address'};
  }
  return { ok: true, text: JSON.stringify({ folders, workspace: 'served-engine', url: origin, key: parsed.engineToken, state: 'ready', message: '' }) };
}

/**
 * The settings of a served run: the studio command is the relay program (node, the relay path, the handoff folder, the serve path),
 * and the agent carries the engine's address and key in its env.
 *
 * @param {{ handoffDir: string, nodePath: string, relayPath: string, servePath: string, serve: { engineUrl: string, engineToken: string } }} input
 * @returns {object}
 */
export function servedStudioSettings({ handoffDir, nodePath, relayPath, servePath, serve }) {
  return {
    jawataChat: {
      studio: { command: nodePath, args: [relayPath, handoffDir, servePath], handoffDir },
      screens: true,
      agent: { env: { JAWATA_URL: serve.engineUrl, JAWATA_KEY: serve.engineToken } },
    },
  };
}

/** Failure texts that say the engine could not be reached, not that it refused the brain. */
const UNREACHED = /does not answer|no resident|unreachable|refused the key|timed out|connection|ECONNREFUSED/i;

/**
 * The READ line of the engine's refusal of a Brain change that names no brain, made on the screens route. ok only when the engine
 * answered 200 or 202 with an error text of its own (no result, not an unreached engine) and the seat's brain did not change; every
 * other case is FAIL with why. Each secret is shown as `<redacted>`.
 *
 * @param {{ reply: { status: number, result?: unknown, error?: unknown }, brainBefore: string, brainAfter: string, secrets?: string[] }} input
 * @returns {string}
 */
export function engineRefusalReading({ reply, brainBefore, brainAfter, secrets = [] }) {
  const redact = (text) => secrets.reduce((acc, secret) => (secret ? acc.split(secret).join('<redacted>') : acc), text);
  const fail = (why) => `READ seats-engine-refusal: FAIL ${redact(why)}`;
  const status = reply?.status;
  if (status === 401) return fail('the engine refused the key (status 401)');
  if (status !== 200 && status !== 202) return fail(`the engine answered status ${status}`);
  if (reply.result !== undefined) return fail('the engine accepted it: a result came back');
  const err = typeof reply.error === 'string' ? reply.error.replace(/\s+/g, ' ').trim() : '';
  if (err === '') return fail('the engine gave no refusal text');
  if (UNREACHED.test(err)) return fail(`the engine did not answer: ${err}`);
  if (brainAfter !== brainBefore) return fail(`the brain changed: the seat reads ${brainAfter}`);
  return `READ seats-engine-refusal: ok ${redact(err.slice(0, 300))}`;
}

/**
 * The reason the engine gives for a Brain change that names no brain: the text of SeatSettingsService.java line 344
 * (org/jawata/mcp/execution/SeatSettingsService.java, `A brain change names no brain.`).
 */
export const BRAIN_REFUSAL_REASON = 'A brain change names no brain.';

/**
 * The three texts of the engine's refusal of a Workflow tab role change that the tree does not allow (developer changed from worker to
 * reviewer while its seat file lists a tool that changes code), as the Workflow tab draws them in `.screen-error` (the page draws the
 * engine's error message). The texts come from SeatSettingsService.java line 505 (`the engine would refuse this tree`, then
 * `developer: it is a reviewer and its file lists '<tool>'`) and SeatTree.java line 289 (`a tool that changes code, but only a worker may
 * hold one`), both in /tmp/28i-s3-model/org.jawata.mcp/src/org/jawata/mcp/execution/.
 */
export const WORKFLOW_REFUSAL_REASONS = [
  'the engine would refuse this tree',
  "developer: it is a reviewer and its file lists '",
  'a tool that changes code, but only a worker may hold one',
];

/**
 * The readiness of the Workflow tab's seat boxes: ready when every name of `want` is one of the drawn box names; `missing` lists the
 * names of `want` not drawn, in the order of `want`.
 *
 * @param {{ boxNames: string[], want: string[] }} input
 * @returns {{ ready: boolean, missing: string[] }}
 */
export function workflowBoxesReading({ boxNames, want }) {
  const missing = want.filter((name) => !boxNames.includes(name));
  return { ready: missing.length === 0, missing };
}

/**
 * The FAIL line of a failed Workflow tab step: the reason, then the Workflow tab's frame text collapsed on whitespace and cut to
 * 300 characters (or `none` when it is empty). No other key is printed.
 *
 * @param {{ what: string, frameText: string }} input
 * @returns {string}
 */
export function workflowFailLine({ what, frameText }) {
  const shownFrame = frameText === '' ? 'none' : collapsed(frameText, 300);
  return `READ seats-refused-reason: FAIL ${what}; the Workflow tab's frame text: ${shownFrame}`;
}

/**
 * The READ line of the refusal the Workflow tab draws: ok with the drawn text (collapsed, cut to 300 characters) when the joined drawn
 * text holds every WORKFLOW_REFUSAL_REASONS text; else FAIL with its first 160 characters; FAIL naming that nothing was drawn when it is empty.
 *
 * @param {{ drawn: string[] }} input the texts of the `.screen-error` elements of the Screens frame
 * @returns {string}
 */
export function workflowRefusalReading({ drawn }) {
  const text = collapsed(drawn.join(' '), drawn.join(' ').length);
  if (text === '') return 'READ seats-refused-reason: FAIL nothing was drawn in a screen-error element';
  if (WORKFLOW_REFUSAL_REASONS.every((reason) => text.includes(reason))) {
    return `READ seats-refused-reason: ok ${text.slice(0, 300)}`;
  }
  return `READ seats-refused-reason: FAIL ${text.slice(0, 160)}`;
}
