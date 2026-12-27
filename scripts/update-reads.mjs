// The pure readers of the update-offer window check: they take the text of the trace file and the stand-in values, and answer the READ lines.
// No file is read here and no process is started.

const DIALOG_LINE = 'dialog Update|Later';

/**
 * The non-empty lines of a trace text, each trimmed, in their order.
 *
 * @param {string} traceText
 * @returns {string[]}
 */
export function traceLines(traceText) {
  return traceText.split('\n').map((line) => line.trim()).filter((line) => line !== '');
}

/**
 * The READ line of the dialog point: ok when the first trace line is the dialog line, else FAIL naming the first line read.
 *
 * @param {{ traceText: string }} input
 * @returns {string}
 */
export function dialogReading({ traceText }) {
  const lines = traceLines(traceText);
  if (lines.length === 0) {
    return 'READ update-offer-dialog: FAIL no trace line';
  }
  if (lines[0] === DIALOG_LINE) {
    return 'READ update-offer-dialog: ok';
  }
  return `READ update-offer-dialog: FAIL ${lines[0]}`;
}

/**
 * The READ line of the chosen point (the run with answer 0): ok when the lines are exactly the dialog line and
 * one open line of the expected url; else FAIL with the lines read joined by " / ".
 *
 * @param {{ traceText: string, expectedUrl: string }} input
 * @returns {string}
 */
export function chosenReading({ traceText, expectedUrl }) {
  const lines = traceLines(traceText);
  const ok = lines.length === 2 && lines[0] === DIALOG_LINE && lines[1] === `open ${expectedUrl}`;
  return ok ? 'READ update-offer-chosen: ok' : `READ update-offer-chosen: FAIL ${lines.join(' / ')}`;
}

/**
 * The READ line of the later point (the run with answer 1): ok when the lines are exactly the dialog line and no open line;
 * else FAIL with the lines read joined by " / ".
 *
 * @param {{ traceText: string }} input
 * @returns {string}
 */
export function laterReading({ traceText }) {
  const lines = traceLines(traceText);
  const ok = lines.length === 1 && lines[0] === DIALOG_LINE;
  return ok ? 'READ update-offer-later: ok' : `READ update-offer-later: FAIL ${lines.join(' / ')}`;
}

/**
 * The text (JSON) of a stand-in version file in the shape the product reader checkUpdate accepts: ide.version, and
 * ide.files[platformKey] with the url and a sha256 of 64 hexadecimal characters (fixed here, the reader requires one).
 *
 * @param {{ platformKey: string, url: string, version: string }} input
 * @returns {string}
 */
export function versionFileFor({ platformKey, url, version }) {
  return JSON.stringify({
    ide: {
      version,
      sourceTag: 'stand-in',
      files: { [platformKey]: { url, sha256: 'b'.repeat(64) } },
    },
  }, null, 2);
}

/**
 * The three environment entries of one run of the window check: the address, the trace file path and the answer as the text 0 or 1.
 *
 * @param {{ address: string, trace: string, answer: number | string }} input
 * @returns {{ JAWATA_UPDATE_ADDRESS: string, JAWATA_UPDATE_TRACE: string, JAWATA_UPDATE_ANSWER: string }}
 */
export function updateEnvironment({ address, trace, answer }) {
  return {
    JAWATA_UPDATE_ADDRESS: address,
    JAWATA_UPDATE_TRACE: trace,
    JAWATA_UPDATE_ANSWER: String(answer),
  };
}
