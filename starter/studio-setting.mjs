// Writes, and removes, the setting jawataChat.studio in the person's settings file: the command that starts the downloaded jawata studio.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const KEY = 'jawataChat.studio';

/**
 * The setting that starts the studio installed in a folder.
 * @param {{installFolder: string, file: string}} options the folder the studio was installed in and the file name it was written as
 * @returns {{command: string, args: string[]}} the program at installFolder/file and the argument that runs it in the background
 */
export function studioSettingFor({ installFolder, file }) {
  return { command: join(installFolder, file), args: ['--background'] };
}

/**
 * Reads the settings file as a JSON object; a missing file is an empty object.
 * @param {string} settingsFile the settings file path
 * @returns {Record<string, unknown>} the settings object
 * @throws {Error} when the file is not a JSON object; the message names the file
 */
function readSettings(settingsFile) {
  if (!existsSync(settingsFile)) return {};
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(settingsFile, 'utf8'));
  } catch {
    throw new Error(`${settingsFile} is not valid JSON; jawataChat.studio is not written`);
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${settingsFile} is not a JSON object; jawataChat.studio is not written`);
  }
  return parsed;
}

/**
 * Writes a settings object through a temporary file in the same folder, renamed over the original.
 * @param {string} settingsFile the settings file path
 * @param {Record<string, unknown>} settings the object to write
 */
function writeSettings(settingsFile, settings) {
  const temporary = `${settingsFile}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(settings, null, 2) + '\n');
  renameSync(temporary, settingsFile);
}

/**
 * Sets jawataChat.studio in the settings file, keeping every other key and the key order.
 * @param {string} settingsFile the settings file path; created when missing
 * @param {{command: string, args: string[]}} setting the setting to write
 * @throws {Error} when the file is not a JSON object; the file is then left unchanged
 */
export function writeStudioSetting(settingsFile, setting) {
  const settings = readSettings(settingsFile);
  settings[KEY] = setting;
  writeSettings(settingsFile, settings);
}

/**
 * Deletes only jawataChat.studio from the settings file; does nothing when the file or the key is absent.
 * @param {string} settingsFile the settings file path
 */
export function removeStudioSetting(settingsFile) {
  if (!existsSync(settingsFile)) return;
  const settings = readSettings(settingsFile);
  if (!(KEY in settings)) return;
  delete settings[KEY];
  writeSettings(settingsFile, settings);
}
