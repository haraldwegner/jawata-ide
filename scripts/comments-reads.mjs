// The comments reader: builds the five-mark document for the Comments screen check, judges what the screen shows,
// and gives the launch environment of the check through the agent path guard. Reads and runs no file.
import { launchEnvironment } from './agent-path.mjs';
import { framesOf, partSelector } from './wizard-reads.mjs';
import { electronLaunchArguments } from './window-reads.mjs';

// The marks the five-mark document must show: one comment, two additions, two removals.
export const FIVE_MARKS = { comment: 1, addition: 2, removal: 2 };

const FIRST_SENTENCE = 'The first sentence gets a comment made with the command.';
const OLD_NAME = 'an old name';

export const FOLDER_README_NAME = 'readme.txt';
export const FOLDER_README_TEXT = 'jawata comments check folder';

// The folder the check opens with the app, from JAWATA_COMMENTS_FOLDER: null when unset or empty; a relative path throws.
export function commentsFolderFromEnv(env) {
  const folder = env.JAWATA_COMMENTS_FOLDER;
  if (folder === undefined || folder === '') return null;
  if (!folder.startsWith('/')) {
    throw new Error(`JAWATA_COMMENTS_FOLDER must be an absolute folder path, got ${folder}`);
  }
  return folder;
}

// The window's launch arguments with the folder added last when there is one.
export function commentsLaunchArguments(root, debugPort, profile, folder) {
  const args = electronLaunchArguments(root, debugPort, profile);
  return typeof folder === 'string' ? [...args, folder] : args;
}

// The screenshot of the check: the name in the window home, with -folder added in folder mode.
export function commentsShotPath(name, folderMode) {
  return `/tmp/28l-ide-window-home/${name}${folderMode === true ? '-folder' : ''}.png`;
}

export function commentsScreenshotPath(folderMode = false) {
  return folderMode ? '/tmp/28l-ide-window-home/comments-folder.png' : '/tmp/28l-ide-window-home/comments.png';
}

// Answers the fixture text with one comment after the first sentence, and the old name replaced by a removal and an addition.
export function fiveMarkDocument(fixtureText) {
  return fixtureText
    .replace(FIRST_SENTENCE, `${FIRST_SENTENCE}{>>shorten this<<}`)
    .replace(OLD_NAME, '{--an old name--}{++a new name++}');
}

// Judges the reading of the Comments screen: one line, ok or the reason it is not.
export function commentsVerdict(reading) {
  const { docRead, errorText, comment, addition, removal } = reading;
  let what;
  if (!docRead) {
    what = 'document not shown';
  } else if (errorText) {
    what = `screen error: ${errorText}`;
  } else if (comment !== FIVE_MARKS.comment || addition !== FIVE_MARKS.addition || removal !== FIVE_MARKS.removal) {
    what = `read ${comment} comments, ${addition} additions, ${removal} removals, expected 1, 2, 2`;
  } else {
    return { lines: ['READ comments: ok'], failed: false };
  }
  return { lines: [`READ comments: FAIL ${what}`], failed: true };
}

// Answers the first frame of the walk whose page has a button with the trimmed text, or null. A frame whose evaluate
// throws (detached) is skipped.
export async function frameWithButton(page, text) {
  for (const frame of await framesOf(page)) {
    let holds;
    try {
      holds = await frame.evaluate(
        (wanted) => [...document.querySelectorAll('button')].some((b) => b.innerText.trim() === wanted),
        text,
      );
    } catch {
      continue;
    }
    if (holds) return frame;
  }
  return null;
}

// The launch environment of the comments check: the agent path guard unchanged.
export function commentsLaunchEnvironment(baseEnv, folders) {
  return launchEnvironment(baseEnv, folders);
}

export function failureScreenshotPath(folderMode = false) {
  return folderMode ? '/tmp/28l-ide-window-home/comments-fail-folder.png' : '/tmp/28l-ide-window-home/comments-fail.png';
}

// Read from Theia's source and settled at the window run: the part's DOM id ends in :jawataChat.screens (plugin-view-registry.js
// line 913); a folded part carries the class collapsed (view-container.js lines 883 and 949); its header toggles the fold
// (view-container.js lines 1038-1044). The earlier title-text selector matched the toolbar, not the title.
const SCREENS_PART_SELECTOR = partSelector('jawataChat.screens');
const PART_HEADER_SELECTOR = '.theia-view-container-part-header';
const COLLAPSED_CLASS = 'collapsed';
const TEXT_LIMIT = 120;
const LABEL_LIMIT = 8;

// One line of a frame: its url, its text (line breaks as one space, cut to 120 characters) and its button labels.
export async function pageLine(frame) {
  let text;
  let labels;
  try {
    ({ text, labels } = await frame.evaluate(() => ({
      text: document.body ? document.body.innerText : '',
      labels: [...document.querySelectorAll('button')]
        .map((b) => b.innerText.trim())
        .filter((t) => t !== ''),
    })));
  } catch {
    return `PAGE: ${frame.url()} | <unreadable> | (none)`;
  }
  const shown = text.replace(/\r\n|\r|\n/g, ' ').slice(0, TEXT_LIMIT);
  const shownLabels = labels.length === 0 ? '(none)' : labels.slice(0, LABEL_LIMIT).join(', ');
  return `PAGE: ${frame.url()} | ${shown} | ${shownLabels}`;
}

// One line per frame of the walk, in walk order.
export async function pageLines(page) {
  const lines = [];
  for (const frame of await framesOf(page)) {
    lines.push(await pageLine(frame));
  }
  return lines;
}

// What to do with the Screens view: click it when it is folded, nothing when it is open, absent when there is none.
export function screensViewAction(state) {
  if (!state.found) return 'absent';
  return state.collapsed ? 'click' : 'none';
}

// Reads the Screens view state in the top page with one evaluate; clicks its header with one more when it is folded.
export async function unfoldScreensView(page) {
  const state = await page.evaluate(
    (partSel, folded) => {
      const part = document.querySelector(partSel);
      return {
        found: part !== null,
        collapsed: part !== null && part.classList.contains(folded),
      };
    },
    SCREENS_PART_SELECTOR,
    COLLAPSED_CLASS,
  );
  const action = screensViewAction(state);
  if (action === 'click') {
    await page.evaluate(
      (partSel, headerSel) => {
        const header = document.querySelector(partSel)?.querySelector(headerSel);
        if (header) header.click();
      },
      SCREENS_PART_SELECTOR,
      PART_HEADER_SELECTOR,
    );
  }
  return action;
}

// The left side bar: its panel and the class a collapsed panel carries, read from packages/jawata-layout (layout-decision.js
// LAYOUT_CSS; layout-frontend-module.js applyStripFloor). The explorer tab id is 'shell-tab-' plus the container id
// (node_modules/@theia/core/lib/browser/shell/tab-bars.js line 273; explorer-view-container: node_modules/@theia/navigator/lib/browser/
// navigator-widget-factory.js line 23). Settled at the window run.
const LEFT_PANEL_SELECTOR = '#theia-left-content-panel';
const LEFT_PANEL_COLLAPSED_CLASS = 'theia-mod-collapsed';
const EXPLORER_TAB_SELECTOR = '#shell-tab-explorer-view-container';

// What to do with the left side bar: click it when collapsed, nothing when open, absent when there is no panel.
export function leftBarAction(state) {
  if (!state.found) return 'absent';
  return state.collapsed ? 'click' : 'none';
}

// Reads the left side bar with one evaluate; clicks the explorer tab with one more when the bar is collapsed.
export async function expandLeftBar(page) {
  const state = await page.evaluate(
    (panelSel, collapsedClass) => {
      const panel = document.querySelector(panelSel);
      return {
        found: panel !== null,
        collapsed: panel !== null && panel.classList.contains(collapsedClass),
      };
    },
    LEFT_PANEL_SELECTOR,
    LEFT_PANEL_COLLAPSED_CLASS,
  );
  const action = leftBarAction(state);
  if (action === 'click') {
    await page.evaluate((tabSel) => {
      const tab = document.querySelector(tabSel);
      if (tab) tab.click();
    }, EXPLORER_TAB_SELECTOR);
  }
  return action;
}

// The Explorer icon: absent when there is no icon, none when it is the active tab, click when it is hidden.
export function explorerAction(state) {
  if (!state.found) return 'absent';
  return state.current ? 'none' : 'click';
}

// Reads the Explorer icon with one evaluate; when it is hidden, selects it with one real mouse click (puppeteer's page.click):
// Lumino selects a tab on pointerdown, so a click event alone does not select it (node_modules/@lumino/widgets/src/tabbar.ts 619-632).
export async function openExplorer(page) {
  const state = await page.evaluate(
    (sel) => {
      const tab = document.querySelector(sel);
      return {
        found: tab !== null,
        current: tab !== null && tab.classList.contains('lm-mod-current'),
      };
    },
    EXPLORER_TAB_SELECTOR,
  );
  const action = explorerAction(state);
  if (action === 'click') await page.click(EXPLORER_TAB_SELECTOR);
  return action;
}

const COMMENTS_STEP_NAMES = [
  'app shell',
  'Explorer icon',
  'Screens view',
  'screens height',
  'Comments tab',
  'Open button',
  'document read',
  'finish the reading',
];

// The name of a step of the comments check, 1 to 8; any other value throws a RangeError naming it.
export function commentsStepName(step) {
  if (!Number.isInteger(step) || step < 1 || step > COMMENTS_STEP_NAMES.length) {
    throw new RangeError(`no comments step ${step}`);
  }
  return COMMENTS_STEP_NAMES[step - 1];
}

// The FAIL line of a step: its number and name, then the detail after a colon when the detail is a non-empty text.
export function commentsStepLine(step, detail) {
  const line = `READ comments: FAIL step ${step} ${commentsStepName(step)}`;
  return typeof detail === 'string' && detail !== '' ? `${line}: ${detail}` : line;
}

// Theia's open dialog (its answer to the screen's Open button): the overlay selector, the text length of its line, the
// location toggle's id. Read from Theia's source (see ## Reading in S12b-open-round-evidence.md); settled at the window run.
const DIALOG_SELECTOR = '#theia-dialog-shell, .dialogOverlay, [role="dialog"], dialog[open]';
const DIALOG_TEXT_LIMIT = 120;
const LOCATION_TOGGLE_ID = 'select-input';

// The CSS selector of the path field of the open dialog, or null when no modal has one.
export function pathFieldIn(modals) {
  const hasInput = (classname) => modals.some((m) => m.inputs.some((i) => i.classes.includes(classname)));
  if (hasInput('theia-LocationTextInput')) return 'input.theia-LocationTextInput';
  if (hasInput('theia-FileNameTextField')) return 'input.theia-FileNameTextField';
  return null;
}

// What to do with the open dialog: type when its path field is there, toggle when its location toggle is the one to press, else none.
export function dialogAction(modals) {
  if (pathFieldIn(modals) !== null) return 'type';
  if (modals.some((m) => m.toggleId === LOCATION_TOGGLE_ID)) return 'toggle';
  return 'none';
}

// One line of the open dialogs: found or none, the modals' classes and text, and the names of their fields.
export function dialogLine(modals) {
  if (modals.length === 0) return 'DIALOG: none |  | ';
  const detail = modals
    .map((m) => `${m.classes} ${m.text.replace(/\r\n|\r|\n/g, ' ').slice(0, DIALOG_TEXT_LIMIT)}`)
    .join(' ; ');
  const fields = modals.flatMap((m) => m.inputs.map((i) => i.placeholder || i.id || i.classes)).join(', ');
  return `DIALOG: found | ${detail} | ${fields}`;
}

// The FAIL line of step 7a: no dialog after the Open button.
export function noDialogLine() {
  return 'READ comments: FAIL step 7a no dialog after Open';
}

// The command and arguments of a whole-display picture: import takes the root window, scrot the path; any other tool throws.
export function screenPictureArguments(tool, pngPath) {
  if (tool === 'import') return { command: 'import', args: ['-window', 'root', pngPath] };
  if (tool === 'scrot') return { command: 'scrot', args: [pngPath] };
  throw new Error(`no screen picture tool named ${tool}`);
}

// The xdotool argument lists that drive the native open dialog like a person: Ctrl+L, the path, Enter.
export function nativeDialogKeystrokes(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) {
    throw new Error(`the native dialog path must be an absolute path, got ${path}`);
  }
  return [
    ['key', 'ctrl+l'],
    ['type', path],
    ['key', 'Return'],
  ];
}

// True when one window name holds Open, Select or Choose in any case; an empty list is false.
export function holdsNativeDialog(names) {
  return names.some((name) => /open|select|choose/i.test(name));
}

export function nativePictureLine(path) {
  return `NATIVE: screen picture ${path}`;
}

export function nativeWindowLine(name) {
  return `NATIVE: window ${name}`;
}

export function nativeDialogLine(present) {
  return present ? 'NATIVE: dialog present' : 'NATIVE: dialog absent';
}

export function noNativeDialogLine() {
  return 'READ comments: FAIL step 7b native dialog absent';
}

// Reads the visible open dialogs in the top page with one evaluate call.
export async function readDialogs(page) {
  return page.evaluate((overlaySel) => {
    const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    return [...document.querySelectorAll(overlaySel)].filter(visible).map((overlay) => {
      const toggle = overlay.querySelector('.theia-LocationInputToggle');
      return {
        classes: typeof overlay.className === 'string' ? overlay.className : '',
        text: overlay.innerText || '',
        inputs: [...overlay.querySelectorAll('input')].filter(visible).map((input) => ({
          classes: input.className,
          placeholder: input.placeholder || '',
          id: input.id || '',
        })),
        toggleId: toggle ? toggle.id : null,
      };
    });
  }, DIALOG_SELECTOR);
}

// True when the text is a string that starts with DIALOGTRACE and a space; false for every other text and for a non-string.
export function isTraceText(text) {
  return typeof text === 'string' && text.startsWith('DIALOGTRACE ');
}

// The report lines of the trace: one page line per page text (or TRACE page: none), then one host line per non-empty host line (or TRACE host: none).
export function traceReport(pageTexts, hostFileText) {
  const pageLines = pageTexts.length === 0 ? ['TRACE page: none'] : pageTexts.map((t) => `TRACE page: ${t}`);
  const hostLines = typeof hostFileText === 'string' ? hostFileText.split('\n').filter((l) => l !== '') : [];
  if (hostLines.length === 0) return [...pageLines, 'TRACE host: none'];
  return [...pageLines, ...hostLines.map((l) => `TRACE host: ${l}`)];
}
