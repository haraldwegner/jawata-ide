// The readiness wait of the Java command check: the jawata Java extension has finished activating and the palette lists a jawata Java row.
// GUESS: the status text is part of document.body.innerText and the phrase is `Activating jawata Java`; confirm on the next window run.
import { paletteRowsOf } from './java-commands-window.mjs';

const ACTIVATING = 'Activating jawata Java';
const ROW_PREFIX = 'jawata java:';
const ROWS_SHOWN = 3;
const ROW_CUT = 40;
const MESSAGE_CUT = 150;

/**
 * Says why the extension is not ready, or answers null when it is.
 *
 * @param {{ bodyText: string, rows: string[] }} input the page's text and the palette rows' texts
 * @returns {string|null} null when ready, otherwise the text of the reason
 */
export function readyFailure({ bodyText, rows }) {
  if (bodyText.includes(ACTIVATING)) {
    return 'the jawata Java extension has not finished activating (the status still says Activating jawata Java)';
  }
  if (rows.some(text => text.toLowerCase().includes(ROW_PREFIX))) return null;
  const shown = rows.slice(0, ROWS_SHOWN).map(text => text.slice(0, ROW_CUT));
  const listed = shown.length ? shown.join(' | ') : 'none';
  return `no jawata Java row in the palette; rows: ${listed}`;
}

/**
 * Polls until the extension is ready or waitMs has passed; throws with the last reason when it is not.
 *
 * @param {{ page: object, sleep: function, waitMs: number, pollMs: number, now?: function }} options the page, the wait, the poll interval and the clock
 * @returns {Promise<void>} resolves when the extension is ready
 */
export async function waitForExtension({ page, sleep, waitMs, pollMs, now = Date.now }) {
  const start = now();
  for (;;) {
    const failure = await pollOnce(page, sleep);
    if (failure === null) return;
    if (now() - start >= waitMs) throw new Error(failure.slice(0, MESSAGE_CUT));
    await sleep(pollMs);
  }
}

// One poll: reads the page text; when the extension is not activating, opens the palette, reads its rows and closes it again.
async function pollOnce(page, sleep) {
  const bodyText = await page.evaluate(() => document.body.innerText);
  if (bodyText.includes(ACTIVATING)) return readyFailure({ bodyText, rows: [] });
  await page.keyboard.press('F1');
  await sleep(500);
  await page.keyboard.type('jawata Java: ');
  await sleep(500);
  const rows = await paletteRowsOf(page);
  await page.keyboard.press('Escape');
  return readyFailure({ bodyText, rows });
}
