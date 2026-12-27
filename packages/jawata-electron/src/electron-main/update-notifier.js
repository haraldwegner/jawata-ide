import fs from 'node:fs';

/**
 * The file the notifier appends its events to, read once at start from JAWATA_UPDATE_TRACE; used only when it is a non-empty text.
 *
 * @type {string | undefined}
 */
const TRACE_PATH = process.env.JAWATA_UPDATE_TRACE || undefined;

/**
 * The button index taken as the person's answer instead of the native dialog, read once at start from
 * JAWATA_UPDATE_ANSWER; only the text 0 or 1 counts, anything else means no preset answer.
 *
 * @type {number | undefined}
 */
const PRESET_ANSWER = process.env.JAWATA_UPDATE_ANSWER === '0' ? 0 : process.env.JAWATA_UPDATE_ANSWER === '1' ? 1 : undefined;

/** The loopback addresses a version file may be read from in the window run; they are fetched like https addresses. */
const LOOPBACK_PREFIXES = ['http://127.0.0.1:', 'http://localhost:'];

/**
 * Gives the version of the running application as electron reports it.
 *
 * @param {{ app: { getVersion: () => string } }} electron the electron app, taken as a parameter
 * @returns {string}
 */
export function installedVersion({ app }) {
  return app.getVersion();
}

/**
 * Reads the version file: an address that starts with https://, with http://127.0.0.1: or with
 * http://localhost: is fetched, and a non-ok answer throws; any other text, such as http://example.com/x,
 * is read as a file path, UTF-8.
 *
 * @param {string} address
 * @returns {Promise<string>}
 */
export async function readVersionFile(address) {
  if (address.startsWith('https://') || LOOPBACK_PREFIXES.some((prefix) => address.startsWith(prefix))) {
    const response = await fetch(address);
    if (!response.ok) {
      throw new Error(`The version file could not be fetched: HTTP ${response.status}.`);
    }
    return response.text();
  }
  return fs.readFileSync(address, 'utf8');
}

/**
 * Shows one dialog that names the available version, with an Update and a Later button. The
 * url is opened in the user's browser only when Update is chosen; nothing is downloaded or opened by itself.
 * When JAWATA_UPDATE_TRACE is set, the events are appended to that file: the dialog line before the answer is taken,
 * and the open line before the url is opened. When JAWATA_UPDATE_ANSWER is 0 or 1, that button is the answer and the native dialog is not shown.
 *
 * @param {{ version: string, url: string }} offer
 * @param {{ dialog: { showMessageBox: Function }, shell: { openExternal: Function } }} electron the electron dialog and shell, taken as a parameter
 * @returns {Promise<void>}
 */
export async function showUpdateOffer({ version, url }, { dialog, shell }) {
  const buttons = ['Update', 'Later'];
  if (TRACE_PATH) {
    fs.appendFileSync(TRACE_PATH, `dialog ${buttons.join('|')}\n`);
  }
  let response = PRESET_ANSWER;
  if (response === undefined) {
    const choice = await dialog.showMessageBox({
      type: 'info',
      message: `jawata-ide version ${version} is available.`,
      buttons,
      defaultId: 0,
      cancelId: 1,
    });
    response = choice.response;
  }
  if (response === 0) {
    if (TRACE_PATH) {
      fs.appendFileSync(TRACE_PATH, `open ${url}\n`);
    }
    await shell.openExternal(url);
  }
}
