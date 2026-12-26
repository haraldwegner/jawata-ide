import fs from 'node:fs';
import { app, dialog, shell } from 'electron';

/**
 * Gives the version of the running application as electron reports it.
 *
 * @returns {string}
 */
export function installedVersion() {
  return app.getVersion();
}

/**
 * Reads the version file: an address that starts with https:// is fetched, and a non-ok answer
 * throws; any other text is read as a file path, UTF-8.
 *
 * @param {string} address
 * @returns {Promise<string>}
 */
export async function readVersionFile(address) {
  if (address.startsWith('https://')) {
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
 *
 * @param {{ version: string, url: string }} offer
 * @returns {Promise<void>}
 */
export async function showUpdateOffer({ version, url }) {
  const choice = await dialog.showMessageBox({
    type: 'info',
    message: `jawata-ide version ${version} is available.`,
    buttons: ['Update', 'Later'],
    defaultId: 0,
    cancelId: 1,
  });
  if (choice.response === 0) {
    await shell.openExternal(url);
  }
}
