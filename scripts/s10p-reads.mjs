// The pure readers of the C5 window check (s10p): they take the text a window shows and the values of the stand-in studio, and answer the READ lines.
// No file is read here, no process is started and no page is opened.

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
 * The READ line of the refused seat change: ok when the engine's refusal text is shown in the Seats tab's text after the
 * change was tried; else FAIL naming the reason and the text read. An empty reason is a FAIL.
 *
 * @param {{ tabText: string, reason: string }} input
 * @returns {string}
 */
export function seatRefusedReading({ tabText, reason }) {
  if (reason === '') {
    return `READ seats-refused-reason: FAIL no refusal reason was given, it reads ${shown(tabText)}`;
  }
  if (tabText.includes(reason)) {
    return 'READ seats-refused-reason: ok';
  }
  return `READ seats-refused-reason: FAIL the engine's reason ${reason} is not shown, the tab reads ${collapsed(tabText, 160)}`;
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
 * The DIAG lines for a seat switch that was not found: the first 600 characters of the seat row's HTML (collapsed), or a line
 * saying no seat row is in the frame, and the Seats tab's text (collapsed and trimmed). No line carries the FAIL marker.
 *
 * @param {{ rowHtml: string | null, tabText: string }} input
 * @returns {string[]}
 */
export function seatSwitchDiag({ rowHtml, tabText }) {
  const rowLine = rowHtml === null
    ? 'DIAG seat-row: no details.seat-row in the frame'
    : `DIAG seat-row: ${collapsed(rowHtml, 600)}`;
  return [rowLine, `DIAG seats-tab-text: ${collapsed(tabText, 600)}`];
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
