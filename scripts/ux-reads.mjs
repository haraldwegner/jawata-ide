// The window check's readers: each takes what the page showed (numbers or text read from it) and answers one verdict line,
// `READ <name>: ok` or `READ <name>: FAIL <what was read>`. Pure: no page, no file, no process. ux-check.mjs reads the page
// and calls these.
import { launchEnvironment } from './agent-path.mjs';

export const READ_NAMES = ['ux-1', 'ux-2', 'ux-5', 'ux-9', 'ux-removed', 'ux-format', 'ux-theme', 'ux-markdown', 'ux-wizard', 'ux-sprint', 'ux-heading', 'ux-tabs', 'ux-screens-error', 'ux-screens-buttons', 'ux-wizard-titles'];

const SCREENS_ERROR_WORDS = ['studio door', 'getDashboard'];
const WIZARD_TITLED_BUTTONS = ['Install or update jawata', 'Update the IDE'];

/** ux-screens-error: the Screens frame shows neither the studio door nor getDashboard (the words of a failed engine call). */
export function screensErrorReading({ frameText }) {
  const page = collapsed(frameText);
  const found = SCREENS_ERROR_WORDS.filter((word) => page.includes(word));
  return verdict('ux-screens-error', found.length > 0 ? found.map((word) => `the Screens frame shows "${word}"`).join('; ') : null);
}

/** ux-screens-buttons: no button of the Screens frame keeps the browser's default grey background. */
export function screensButtonsReading({ buttons }) {
  if (buttons.length === 0) return verdict('ux-screens-buttons', 'no button in the Screens frame');
  const grey = buttons.filter((button) => spaceless(button.background) === spaceless(BROWSER_DEFAULT_LIGHT.background));
  return verdict('ux-screens-buttons', grey.length > 0 ? grey.map((button) => `the button "${collapsed(button.text)}" has the browser default grey`).join('; ') : null);
}

/** ux-wizard-titles: the two wizard buttons are present and each carries a title. */
export function wizardTitlesReading({ buttons }) {
  const fails = [];
  for (const name of WIZARD_TITLED_BUTTONS) {
    const button = buttons.find((b) => collapsed(b.text) === name);
    if (button === undefined) fails.push(`no button "${name}"`);
    else if (collapsed(button.title) === '') fails.push(`the button "${name}" has no title`);
  }
  return verdict('ux-wizard-titles', fails.length > 0 ? fails.join('; ') : null);
}

const WIZARD_LINE = 'jawata is not installed or not running';
const WIZARD_BUTTON = 'Install or update jawata';
const WIZARD_SECRETS = ['javaStatus', 'studio door', 'JAWATA_URL'];
const BROWSER_DEFAULT_LIGHT = { background: 'rgb(239, 239, 239)', color: 'rgb(0, 0, 0)' };

const verdict = (name, failure) => (failure === null ? `READ ${name}: ok` : `READ ${name}: FAIL ${failure}`);
const spaceless = (text) => String(text).replace(/\s/g, '');
const collapsed = (text) => String(text).replace(/\s+/g, ' ').trim();

/** ux-1: every tab of the left icon row is shown, and no overflow menu button is shown for the left side bar. */
export function leftRowReading({ tabs, overflowShown }) {
  const hidden = tabs.filter((tab) => tab.hidden).map((tab) => tab.label);
  const parts = [];
  if (hidden.length > 0) parts.push(`hidden tabs: ${hidden.join(', ')}`);
  if (overflowShown) parts.push('the overflow menu of the left side bar is shown');
  return verdict('ux-1', parts.length > 0 ? parts.join('; ') : null);
}

/** The first painted colour of an element and its ancestors, nearest first; 'transparent' when none is painted. */
export function paintedColour(chain) {
  const painted = chain.find((colour) => {
    const bare = spaceless(colour);
    return bare !== 'transparent' && bare !== 'rgba(0,0,0,0)';
  });
  return painted === undefined ? 'transparent' : painted;
}

/** ux-2: the left and bottom panels have the background colour of the main panel. */
export function backgroundReading({ main, left, bottom }) {
  const other = [['left', left], ['bottom', bottom]].filter(([, colour]) => spaceless(colour) !== spaceless(main));
  if (other.length === 0) return verdict('ux-2', null);
  return verdict('ux-2', `${other.map(([name, colour]) => `${name} ${colour}`).join(', ')}, main ${main}`);
}

/**
 * ux-5: the title-bar slot has an image; the welcome page and the About dialog show the image mark with no j letter tile and no
 * 0.0.0 text; the version line reads Version: <package version> when that is not 0.0.0 and is absent when it is; About names no @theia/ extension.
 */
export function titleAboutReading({ slotImage, packageVersion, welcome, about }) {
  const fails = [];
  if (!slotImage || slotImage === 'none') fails.push('the title-bar slot has no image');
  for (const [page, shown] of [['welcome page', welcome], ['About', about]]) {
    if (!shown.mark) fails.push(`the ${page} shows no image mark`);
    if (shown.letterTile) fails.push(`the ${page} shows the j letter tile`);
    if (shown.text.includes('0.0.0')) fails.push(`the ${page} shows 0.0.0`);
  }
  if (about.text.includes('@theia/')) fails.push('About names an @theia/ extension');
  const expected = `Version: ${packageVersion}`;
  if (packageVersion === '0.0.0') {
    if (welcome.text.includes('Version:') || about.text.includes('Version:')) fails.push('a version line shows for 0.0.0');
  } else if (!welcome.text.includes(expected) && !about.text.includes(expected)) {
    fails.push(`no line reads ${expected}`);
  }
  return verdict('ux-5', fails.length > 0 ? fails.join('; ') : null);
}

/**
 * ux-9: at first start the left side bar shows the Explorer with content; folding it makes the editor at least 300 px wider and
 * leaves no stray EXPLORER header in the folded left side bar. The left tabs measured after the fold must all have a width and a height.
 */
export function explorerReading({ explorerShown, leftHasContent, editorBefore, editorAfter, strayHeaderVisible, tabsAfterFold }) {
  const fails = [];
  if (!explorerShown || !leftHasContent) fails.push('the left side bar is empty at first start');
  const gain = editorAfter - editorBefore;
  if (gain < 300) fails.push(`the editor grew by ${gain} px, less than 300`);
  if (strayHeaderVisible) fails.push('a stray EXPLORER header is visible in the folded left side bar');
  if (tabsAfterFold.length === 0 || tabsAfterFold.some((t) => t.width === 0 || t.height === 0)) {
    fails.push('the left tabs are not visible after the fold');
  }
  return verdict('ux-9', fails.length > 0 ? fails.join('; ') : null);
}

/** ux-removed: no Collaborate in the status bar, no Memory Inspector in the right side bar, no Testing in the left side bar. */
export function removedNamesReading({ statusBar, rightBar, leftBar }) {
  const found = [['Collaborate', statusBar], ['Memory Inspector', rightBar], ['Testing', leftBar]]
    .filter(([name, text]) => text.includes(name))
    .map(([name]) => `${name} is shown`);
  return verdict('ux-removed', found.length > 0 ? found.join('; ') : null);
}

/** ux-format: the Format list of the Open pop-up of the Comments tab has Markdown files. */
export function formatReading({ formatItems }) {
  return verdict('ux-format', formatItems.includes('Markdown files') ? null : `Format list: ${formatItems.join(', ')}`);
}

/** ux-theme: the colour theme picker shows the row jawata-ultra once, and no row reads jawata-ultra jawata-ultra. */
export function themeReading({ rows }) {
  const doubled = rows.find((row) => row.includes('jawata-ultra jawata-ultra'));
  if (doubled !== undefined) return verdict('ux-theme', `the picker shows "${doubled}"`);
  const count = rows.filter((row) => row.trim() === 'jawata-ultra').length;
  return verdict('ux-theme', count === 1 ? null : `the picker shows jawata-ultra ${count} times`);
}

/** ux-markdown: the language item of a .md file in the editor reads Markdown, not Plain Text. */
export function markdownReading({ languageItem }) {
  const ok = languageItem.includes('Markdown') && !languageItem.includes('Plain Text');
  return verdict('ux-markdown', ok ? null : `the language item reads ${languageItem}`);
}

/** ux-wizard: the page shows the no-engine line and the Install or update jawata button, and none of the internal names. */
export function wizardTextReading({ pageText, buttons }) {
  const fails = [];
  const page = collapsed(pageText);
  if (!page.includes(WIZARD_LINE)) fails.push(`the page has no line "${WIZARD_LINE}"`);
  if (!buttons.map(collapsed).includes(WIZARD_BUTTON)) fails.push(`no button "${WIZARD_BUTTON}"`);
  for (const secret of WIZARD_SECRETS) {
    if (page.includes(secret)) fails.push(`${secret} is on the page`);
  }
  return verdict('ux-wizard', fails.length > 0 ? fails.join('; ') : null);
}

/** ux-sprint: a view part named Jawata Sprint Manager is there. */
export function sprintReading({ parts }) {
  return verdict('ux-sprint', parts.includes('Jawata Sprint Manager') ? null : `no view part named Jawata Sprint Manager among ${parts.join(', ')}`);
}

/** ux-heading: the Screens heading reads jawata-ide. */
export function headingReading({ heading }) {
  return verdict('ux-heading', heading.trim() === 'jawata-ide' ? null : `the Screens heading reads ${heading}`);
}

/** ux-tabs: the Screens tab buttons are not in the browser's default light colours; they carry the theme's own. */
export function tabColourReading({ button }) {
  const isDefault = spaceless(button.background) === spaceless(BROWSER_DEFAULT_LIGHT.background)
    && spaceless(button.color) === spaceless(BROWSER_DEFAULT_LIGHT.color);
  return verdict('ux-tabs', isDefault ? `the tab buttons are in the browser default light colours ${button.background} on ${button.color}` : null);
}

/** The launch environment of the window check: the agent path guard of agent-path.mjs, which refuses a real agent program on the PATH. */
export function uxLaunchEnvironment(baseEnv, folders) {
  return launchEnvironment(baseEnv, folders);
}

/** The one diagnostic line of the left side bar: `DIAG ux-1: ` and the JSON of the start and the state after the Explorer opens. */
export function diagLine({ start, afterExplorer }) {
  return `DIAG ux-1: ${JSON.stringify({ start, afterExplorer })}`;
}

/** The menu item whose trimmed text starts with startText (its box is kept), or null when none does. */
export function menuItemIn(items, startText) {
  return items.find((item) => item.text.trim().startsWith(startText)) ?? null;
}

/** One line of the Open File step's visible text, collapsed to single spaces and cut to 200 characters. */
export function markdownDiagLine(visibleText) {
  return `DIAG ux-markdown: ${String(visibleText).replace(/\s+/g, ' ').trim().slice(0, 200)}`;
}

/** One line of the wizard's frames: `DIAG ux-wizard: ` and each frame as `<id> => <text>` (text cut to 80 characters), joined with ` | `. */
export function wizardDiagLine(frames) {
  if (frames.length === 0) return 'DIAG ux-wizard: no frames';
  const entries = frames.map(({ id, text }) => `${id} => ${String(text).replace(/\s+/g, ' ').trim().slice(0, 80)}`);
  return `DIAG ux-wizard: ${entries.join(' | ')}`;
}

/** The two events of Ctrl+<key> for the debugging protocol's Input.dispatchKeyEvent: a keyDown then a keyUp, modifiers 2 (Control). */
export function controlKeyEvents(key, code, windowsVirtualKeyCode) {
  const base = { modifiers: 2, key, code, windowsVirtualKeyCode };
  return [{ type: 'keyDown', ...base }, { type: 'keyUp', ...base }];
}
