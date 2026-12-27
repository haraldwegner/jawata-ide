/**
 * The formatter-profile reading of the window check: the engine's jawata.formatter.profile setting, read by the effect a
 * person sees. The reading formats a fixture with the setting unset, writes the setting into the window's settings file,
 * formats the same fixture again and says whether the indentation changed from four spaces to two.
 *
 * GUESSES (inferred from scripts/java-commands-check.mjs and the S10c evidence; the window run must confirm them):
 * - Control+P quick open with the file name, then Enter, opens Fmt.java, as snippetsCheck does for Hello.java.
 * - F1 opens the command palette, and typing "Format Document" then Enter runs the formatter.
 * - the window watches <homeFolder>/.theia/settings.json and sends the engine the change without a restart.
 * - the engine takes the formatter profile at the next format request, within wait.docMs milliseconds.
 * - context.say takes one line of text; context.wait is an object with a docMs number; context.sleep takes milliseconds.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** The name of the picture and the start of the READ line. */
const NAME = 'java-setting-formatter-profile';
const READ_PREFIX = `READ ${NAME}:`;

/** The key of the engine's formatter profile setting in the window's settings file. */
const SETTING_KEY = 'jawata.formatter.profile';

/** The longest reason written on a FAIL line. */
const REASON_LIMIT = 160;

/** The Eclipse formatter profile XML that sets the indentation to two spaces. */
export const FORMATTER_PROFILE_XML = '<profiles version="22"><profile kind="CodeFormatterProfile" name="check" version="22">'
  + '<setting id="org.eclipse.jdt.core.formatter.tabulation.char" value="space"/>'
  + '<setting id="org.eclipse.jdt.core.formatter.tabulation.size" value="2"/>'
  + '<setting id="org.eclipse.jdt.core.formatter.indentation.size" value="2"/>'
  + '</profile></profiles>\n';

/** The fixture class, unformatted: its statements start at column zero and a nested block is present. */
const FIXTURE_TEXT = 'package demo.a;\n\npublic class Fmt {\nvoid run(int n) {\nint total = 0;\nif (n > 0) {\ntotal = n;\n}\n}\n}\n';

/**
 * The indentation of the first indented line of a Java text.
 *
 * @param {string} javaText the text
 * @returns {number|string|null} the count of leading spaces, 'tab' when that line starts with a tab, or null when no line
 *     is indented
 */
export function indentOf(javaText) {
  for (const line of String(javaText).split('\n')) {
    if (line.startsWith('\t')) {
      return 'tab';
    }
    const spaces = /^( +)\S/.exec(line);
    if (spaces) {
      return spaces[1].length;
    }
  }
  return null;
}

/**
 * The READ line of the formatter-profile reading.
 *
 * @param {{before: number|string|null, after: number|string|null}} reading the indentation before and after the profile
 * @returns {string} the ok line, or a FAIL line whose reason is cut to 160 characters
 */
export function formatterReading({ before, after }) {
  let reason = null;
  if (before === null || before === undefined || after === null || after === undefined) {
    reason = 'the file was not written after Save';
  } else if (before !== 4) {
    reason = `the first format (setting unset) gave ${before}, expected 4`;
  } else if (after !== 2) {
    reason = `the profile gave ${after}, expected 2`;
  }
  if (reason === null) {
    return `${READ_PREFIX} ok unset gave ${before} spaces, the profile gave ${after}`;
  }
  return `${READ_PREFIX} FAIL ${reason.slice(0, REASON_LIMIT)}`;
}

/**
 * Writes the profile XML and the unformatted fixture class.
 *
 * @param {{projectFolder: string, scratchFolder: string, javaCommand: string}} options the project folder, the scratch
 *     folder for the profile, and the java command (kept for the caller; not used by the writing)
 * @returns {{profilePath: string, fixturePath: string}} the two paths written
 */
export function prepareFormatterFixture({ projectFolder, scratchFolder, javaCommand }) {
  mkdirSync(scratchFolder, { recursive: true });
  const profilePath = join(scratchFolder, 'formatter-profile.xml');
  writeFileSync(profilePath, FORMATTER_PROFILE_XML);
  const folder = join(projectFolder, 'src', 'main', 'java', 'demo', 'a');
  mkdirSync(folder, { recursive: true });
  const fixturePath = join(folder, 'Fmt.java');
  writeFileSync(fixturePath, FIXTURE_TEXT);
  return { profilePath, fixturePath, javaCommand };
}

/**
 * Reads the window's settings file, or an empty object when it cannot be read.
 *
 * @param {string} homeFolder the window's home folder
 * @returns {object} the settings
 */
function readSettings(homeFolder) {
  try {
    return JSON.parse(readFileSync(join(homeFolder, '.theia', 'settings.json'), 'utf8'));
  } catch {
    return {};
  }
}

/**
 * Writes the window's settings file, keeping the other keys.
 *
 * @param {string} homeFolder the window's home folder
 * @param {object} settings the settings to write
 */
function writeSettings(homeFolder, settings) {
  mkdirSync(join(homeFolder, '.theia'), { recursive: true });
  writeFileSync(join(homeFolder, '.theia', 'settings.json'), JSON.stringify(settings));
}

/**
 * Opens the fixture through quick open, formats it through the palette, saves it and reads its indentation from disk.
 *
 * @param {object} context the page, sleep helper and the fixture path
 * @returns {Promise<number|string|null>} the indentation read after Save
 */
async function formatAndSave({ page, sleep, fixturePath, pressChord }) {
  await pressChord(page, 'Control+P');
  await sleep(500);
  await page.keyboard.type('Fmt.java');
  await sleep(500);
  await page.keyboard.press('Enter');
  await sleep(1500);
  await page.keyboard.press('F1');
  await sleep(300);
  await page.keyboard.type('Format Document');
  await sleep(500);
  await page.keyboard.press('Enter');
  await sleep(1000);
  await pressChord(page, 'Control+S');
  await sleep(800);
  return indentOf(readFileSync(fixturePath, 'utf8'));
}

/**
 * Runs the formatter-profile reading through the page: formats with the setting unset, sets the profile, formats again
 * and says the READ line. The picture is taken before the line is said.
 *
 * @param {object} context the page, the say, picture, sleep and wait helpers, and the folders
 * @returns {Promise<boolean>} true when the reading is ok
 */
export async function runFormatterSetting(context) {
  const { page, say, picture, sleep, wait, projectFolder, javaCommand, homeFolder, scratchFolder, pressChord } = context;
  const docMs = Number(wait?.docMs) || 10000;
  let step = 'prepare the fixture';
  let line;
  try {
    const { profilePath, fixturePath } = prepareFormatterFixture({ projectFolder, scratchFolder, javaCommand });
    step = 'clear the setting';
    const unset = readSettings(homeFolder);
    delete unset[SETTING_KEY];
    writeSettings(homeFolder, unset);
    step = 'format with the setting unset';
    const before = await formatAndSave({ page, sleep, fixturePath, pressChord });
    step = 'set the profile';
    writeSettings(homeFolder, { ...unset, [SETTING_KEY]: profilePath });
    step = 'format with the profile';
    let after = null;
    const deadline = Date.now() + docMs;
    do {
      writeFileSync(fixturePath, FIXTURE_TEXT);
      after = await formatAndSave({ page, sleep, fixturePath, pressChord });
      if (after === 2 || Date.now() >= deadline) {
        break;
      }
      await sleep(1000);
    } while (true);
    await picture(page, NAME);
    line = formatterReading({ before, after });
  } catch (error) {
    await picture(page, NAME);
    line = `${READ_PREFIX} FAIL ${step}: ${String(error.message).slice(0, REASON_LIMIT)}`;
  }
  say(line);
  return line.startsWith(`${READ_PREFIX} ok`);
}
