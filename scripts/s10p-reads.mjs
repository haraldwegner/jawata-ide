// The pure readers of the C5 window check (s10p): they take the text a window shows and the values of the stand-in studio, and answer the READ lines.
// No file is read here, no process is started and no page is opened.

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
 * A brain name the engine does not list: `c5g-no-such-brain`, or `c5g-no-such-brain-2` when some seat already holds the first.
 *
 * @param {unknown} seatsViewAnswer
 * @returns {string}
 */
export function unlistedBrainName(seatsViewAnswer) {
  const seats = seatsViewAnswer !== null && typeof seatsViewAnswer === 'object' && Array.isArray(seatsViewAnswer.seats) ? seatsViewAnswer.seats : [];
  const held = seats.some((seat) => seat !== null && typeof seat === 'object' && seat.brain === 'c5g-no-such-brain');
  return held ? 'c5g-no-such-brain-2' : 'c5g-no-such-brain';
}

/**
 * The JSON text of the named arguments of the door's seatChange call: a Brain change to `brainName` for `seatName`.
 *
 * @param {string} seatName
 * @param {string} brainName
 * @returns {string}
 */
export function brainChangeBody(seatName, brainName) {
  return JSON.stringify({ seat: seatName, change: { setting: 'brain', brain: brainName, model: null } });
}

/** Failure texts that say the engine could not be reached, not that it refused the brain. */
const UNREACHED = /does not answer|no resident|unreachable|refused the key|timed out|connection|ECONNREFUSED/i;

/**
 * The READ line of the engine's refusal of a brain change made through the studio door. ok only when the door answered 200 with an
 * `err` that is the engine's own (not the studio's `is not a brain a hire can start`, not an unreached engine, not a key refusal), and
 * the seat's brain was not stored. Each secret is shown as `<redacted>`.
 *
 * @param {{ doorReply: { status: number, ok?: unknown, err?: unknown }, brainAfter: string, brainName: string, secrets: string[] }} input
 * @returns {string}
 */
export function engineRefusalReading({ doorReply, brainAfter, brainName, secrets }) {
  const redact = (text) => secrets.reduce((acc, secret) => (secret ? acc.split(secret).join('<redacted>') : acc), text);
  const fail = (why) => `READ seats-engine-refusal: FAIL ${redact(why)}`;
  const reply = doorReply ?? {};
  if (reply.status === 401) return fail('the door refused the key (status 401)');
  if (reply.status !== 200) return fail(`the door answered status ${reply.status}`);
  const err = typeof reply.err === 'string' ? reply.err.replace(/\s+/g, ' ').trim() : '';
  if (err === '') return fail('the door gave no refusal text');
  if (err.includes('is not a brain a hire can start')) return fail(`the studio refused it itself, not the engine: ${err}`);
  if (UNREACHED.test(err)) return fail(`the engine did not answer: ${err}`);
  if (reply.ok !== undefined) return fail('the engine accepted it: the door answered ok');
  if (brainAfter === brainName) return fail(`the brain is stored: the seat reads ${brainAfter}`);
  return `READ seats-engine-refusal: ok ${redact(err.slice(0, 300))}`;
}
