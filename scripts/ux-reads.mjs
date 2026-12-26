// The window check's readers: each takes what the page showed (numbers or text read from it) and answers one verdict line,
// `READ <name>: ok` or `READ <name>: FAIL <what was read>`. Pure: no page, no file, no process. ux-check.mjs reads the page
// and calls these.
import { launchEnvironment } from './agent-path.mjs';

export const READ_NAMES = ['ux-1', 'ux-2', 'ux-5', 'ux-9', 'ux-removed', 'ux-format', 'ux-theme', 'ux-markdown', 'ux-wizard', 'ux-sprint', 'ux-heading', 'ux-tabs'];

const WIZARD_LINE = 'jawata is not installed or not running';
const WIZARD_BUTTON = 'Install or update jawata';
const WIZARD_SECRETS = ['javaStatus', 'studio door', 'JAWATA_URL'];
const BROWSER_DEFAULT_LIGHT = { background: 'rgb(239, 239, 239)', color: 'rgb(0, 0, 0)' };

const verdict = (name, failure) => (failure === null ? `READ ${name}: ok` : `READ ${name}: FAIL ${failure}`);
const spaceless = (text) => String(text).replace(/\s/g, '');

/** ux-1: every tab of the left icon row is shown, and no overflow menu button is shown for the left side bar. */
export function leftRowReading({ tabs, overflowShown }) {
  const hidden = tabs.filter((tab) => tab.hidden).map((tab) => tab.label);
  const parts = [];
  if (hidden.length > 0) parts.push(`hidden tabs: ${hidden.join(', ')}`);
  if (overflowShown) parts.push('the overflow menu of the left side bar is shown');
  return verdict('ux-1', parts.length > 0 ? parts.join('; ') : null);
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
 * ux-9: at first start the left side bar shows the Explorer with content; after folding it the left width is its icon row's floor and the
 * editor is wider by the freed width.
 */
export function explorerReading({ explorerShown, leftWidth, leftHasContent, foldedWidth, floor, editorGain, freedWidth }) {
  const fails = [];
  if (!explorerShown || leftWidth <= 0 || !leftHasContent) fails.push('the left side bar is empty at first start');
  if (foldedWidth !== floor) fails.push(`folded width ${foldedWidth} is not the floor ${floor}`);
  if (editorGain !== freedWidth) fails.push(`the editor gained ${editorGain}, the freed width is ${freedWidth}`);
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
  if (!pageText.includes(WIZARD_LINE)) fails.push(`the page has no line "${WIZARD_LINE}"`);
  if (!buttons.includes(WIZARD_BUTTON)) fails.push(`no button "${WIZARD_BUTTON}"`);
  for (const secret of WIZARD_SECRETS) {
    if (pageText.includes(secret)) fails.push(`${secret} is on the page`);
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
