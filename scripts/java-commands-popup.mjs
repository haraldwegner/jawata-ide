// Closes the folder pop-up of the Java window check.

/**
 * The accept label of the folder pop-up: Theia's own `Open` button. A command that opens a different dialog passes its own label.
 * @type {string}
 */
export const POPUP_ACCEPT_LABEL = 'Open';

/**
 * Closes the open pop-up with Escape. It reads the dialogs, answers true at once when they are closed, else presses Escape and
 * waits settleMs; it repeats up to attempts times and reads the dialogs once more after the last press.
 * @param {{ page: { keyboard: { press: (key: string) => Promise<unknown> } }, readDialogs: (page: object) => Promise<unknown>,
 *   dialogClosed: (dialogs: unknown) => boolean, sleep: (ms: number) => Promise<unknown>, settleMs: number, attempts: number }} options
 * @returns {Promise<boolean>} true when the dialogs are closed, false when they are still open after the last attempt
 */
export async function closePopUp({ page, readDialogs, dialogClosed, sleep, settleMs, attempts }) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (dialogClosed(await readDialogs(page))) return true;
    await page.keyboard.press('Escape');
    await sleep(settleMs);
  }
  return dialogClosed(await readDialogs(page));
}
