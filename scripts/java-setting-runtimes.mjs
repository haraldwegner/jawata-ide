/**
 * The runtimes reading of the window check: whether the jawataJava.runtimes setting is in the window's settings file
 * (written by the java-cmd-add-runtime command of the same run) and whether the engine's use of it is seen in the app log.
 *
 * GUESSES (inferred, not proven; the window run must confirm them):
 * - the settings file holds the setting under the flat key jawataJava.runtimes, as the command writes it; the nested
 *   form jawataJava: { runtimes } is read too;
 * - the app log is app-<basename of homeFolder>.log under shotsFolder, as startApp in java-commands-check.mjs names it;
 * - the engine writes no log line about the editor's runtimes (checked by reading EditorRuntimes.java in the engine
 *   branch: no log call), so engine use is reported as not seen until the engine logs one.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

/** The start of every READ line of this reading. */
const PREFIX = 'READ java-setting-runtimes: ';

/** The longest reason or log line printed, in characters. */
const CUT = 160;

/**
 * The text the engine writes to its log when it uses an editor runtime. The engine writes none (see the GUESSES above),
 * so this is null and engine use is never seen.
 */
const ENGINE_RUNTIME_LOG_TEXT = null;

/**
 * The runtime entries of a settings text: the flat key jawataJava.runtimes, else the nested jawataJava.runtimes.
 *
 * @param {string} settingsText the text of settings.json
 * @returns {Array<object>} the entries; empty when the key is absent or the text is not JSON
 */
export function runtimeEntriesOf(settingsText) {
  let parsed;
  try {
    parsed = JSON.parse(settingsText);
  } catch {
    return [];
  }
  const flat = parsed?.['jawataJava.runtimes'];
  if (Array.isArray(flat)) {
    return flat;
  }
  const nested = parsed?.jawataJava?.runtimes;
  return Array.isArray(nested) ? nested : [];
}

/**
 * The READ line of the runtimes setting: ok when an entry has a name and a path that holds bin/java, else a FAIL line
 * naming the reason.
 *
 * @param {{entries: Array<object>, javaHomeExists: (path: string) => boolean}} input the entries and the bin/java check
 * @returns {string} the READ line
 */
export function runtimesReading({ entries, javaHomeExists }) {
  if (entries.length === 0) {
    return fail('no entry in jawataJava.runtimes: select java-cmd-add-runtime in the same run');
  }
  const good = entries.find((e) => e && e.name && e.path && javaHomeExists(e.path));
  if (good) {
    return `${PREFIX}ok ${entries.length} runtime(s) in the settings, ${good.name} -> ${good.path}`;
  }
  const first = entries[0];
  if (!first.name || !first.path) {
    return fail(`the entry ${first.name ?? ''} has no name or no path`);
  }
  return fail(`the path ${first.path} holds no bin/java`);
}

/**
 * The READ line of the engine's use of the runtimes: seen when the log holds the engine's runtime line, else not seen.
 *
 * @param {{logText: string}} input the text of the app log, possibly empty
 * @returns {string} the READ line
 */
export function engineUseReading({ logText }) {
  if (ENGINE_RUNTIME_LOG_TEXT !== null) {
    const line = logText.split('\n').find((l) => l.includes(ENGINE_RUNTIME_LOG_TEXT));
    if (line !== undefined) {
      return `${PREFIX}engine use seen ${line.slice(0, CUT)}`;
    }
  }
  return `${PREFIX}engine use not seen`;
}

/**
 * Runs the runtimes reading through the page: takes a picture, then says the runtimes line and the engine-use line.
 * A throw says a FAIL line after the picture.
 *
 * @param {object} context the page, the say, picture, sleep and wait helpers and the folders
 * @returns {Promise<boolean>} true when the runtimes line starts with ok
 */
export async function runRuntimesSetting(context) {
  const { page, say, picture, homeFolder, shotsFolder } = context;
  let runtimesLine;
  let logText = '';
  try {
    const settingsText = readFileSync(join(homeFolder, '.theia', 'settings.json'), 'utf8');
    const entries = runtimeEntriesOf(settingsText);
    runtimesLine = runtimesReading({ entries, javaHomeExists: (p) => existsSync(join(p, 'bin', 'java')) });
  } catch (error) {
    runtimesLine = fail(String(error.message));
  }
  try {
    logText = readFileSync(join(shotsFolder, `app-${basename(homeFolder)}.log`), 'utf8');
  } catch {
    logText = '';
  }
  await picture(page, 'java-setting-runtimes');
  say(runtimesLine);
  say(engineUseReading({ logText }));
  return runtimesLine.startsWith(`${PREFIX}ok`);
}

/**
 * A FAIL READ line with its reason cut to the printed length.
 *
 * @param {string} reason the reason
 * @returns {string} the READ line
 */
function fail(reason) {
  return `${PREFIX}FAIL ${reason.slice(0, CUT)}`;
}
