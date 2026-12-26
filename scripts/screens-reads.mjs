// Pure readers of the Screens window check (screens-check.mjs). Each returns `READ <name>: ok` or `READ <name>: FAIL <what was read>`.
// Pure: no page, no file, no process. screens-check.mjs reads the window and passes the readings here.

// The verdict line, the same shape as the readers of java-reads.mjs.
const verdict = (name, failure) => (failure === null ? `READ ${name}: ok` : `READ ${name}: FAIL ${failure}`);

// The tab labels of the Screens page, in the order of App.svelte's nav (lines 427-486).
// All eight are required: jawata-ide's page passes hostScreens.comments (vscode/src/webview/screens.ts lines 91-102), so Comments shows.
export const SCREEN_TABS = {
  required: ['Dashboard', 'Memory', 'Reporting', 'Seats', 'Workflow', 'Comments', 'Settings', 'Help'],
};

// screen-tabs: every required label is present.
export function screenTabsReading({ labels }) {
  const missing = SCREEN_TABS.required.find((label) => !labels.includes(label));
  return verdict('screen-tabs', missing === undefined ? null : `the tab "${missing}" is missing, the tabs are ${JSON.stringify(labels)}`);
}

// The five empty-state phrases of Memory.tsx (lines 371, 392, 408, 446, 471).
const EMPTY_PHRASES = [
  'No copies yet.',
  'No rules yet.',
  'No entries in this store yet',
  'No action run yet',
  'No extra memory roots yet.',
];

// The start of the screen's own placeholder text (Memory.tsx line 446 and MemoryView.svelte line 1370 show the same sentence before any action).
const PLACEHOLDER_START = 'No action run yet';

// The reading of the active tab after a click on tab `tabName`: ok when the active tab is that tab, else a FAIL line naming both.
export function activeTabReading(tabName, active) {
  return active === tabName
    ? `READ screen-active-${tabName}: ok`
    : `READ screen-active-${tabName}: FAIL the active tab is "${active}", not ${tabName}`;
}

// The diagnostic line for the active tab read before the first click: it names the tab and the active tab read.
export function activeTabDiag(tabName, active) {
  return `DIAG active-tab-before-click: tab ${tabName}, active tab "${active}"`;
}

// The CSS selector that finds the startupproblem screen's frame: the marker selector of the startupproblem entry of the list.
export function startupFrameSelector(screens) {
  const entry = screens.find((screen) => screen.name === 'startupproblem');
  if (entry === undefined) throw new Error('no startupproblem entry in the screens list');
  return entry.marker.selector;
}

// The texts of the built bundle that start with the placeholder. In the real bundle the sentence sits inside a single-quoted string, as
// HTML (`Tr('<p class=\"hint\">No action run yet …</p>')`), so a text ends at the first `<`, quote or
// backtick; its escapes (such as \u2014) are decoded with JSON.parse when present. A text that does not parse is skipped.
export function placeholdersFromBundle(bundleText) {
  const found = [];
  let from = 0;
  for (;;) {
    const at = bundleText.indexOf(PLACEHOLDER_START, from);
    if (at === -1) break;
    from = at + PLACEHOLDER_START.length;
    let end = at;
    while (end < bundleText.length && !'"\'`<'.includes(bundleText[end])) end += 1;
    let decoded;
    try {
      decoded = JSON.parse(`"${bundleText.slice(at, end)}"`);
    } catch {
      continue;
    }
    if (!found.includes(decoded)) found.push(decoded);
  }
  return found;
}

// The frame text with every placeholder text removed (all occurrences), so the placeholder is not read as an empty state.
const withoutPlaceholders = (text, placeholders) => placeholders.reduce((rest, placeholder) => rest.split(placeholder).join(''), text);

// screen-empty: the frame text of a screen holds none of the empty-state phrases (the screen has content).
export function screenEmptyReading(screenName, frameText, placeholders = []) {
  const phrase = EMPTY_PHRASES.find((candidate) => withoutPlaceholders(frameText, placeholders).includes(candidate));
  return verdict('screen-empty', phrase === undefined ? null : `the ${screenName} screen shows the empty state "${phrase}"`);
}

// The error marker of mount.tsx (line 32): the banner error class and the no-screen sentence.
const ERROR_MARKER = 'jawata has no screen named';

// screen-error: the frame text of a screen holds no error marker.
export function screenErrorReading(screenName, frameText) {
  return verdict('screen-error', frameText.includes(ERROR_MARKER) ? `the ${screenName} screen shows the error "${ERROR_MARKER}"` : null);
}

// The 16 studio screens, in order. `file` is the component's file; `tab` is the Screens tab it is found on (null: not on a tab);
// `marker` is what the driver looks for: a CSS `selector`, and a `text` the element must contain when one is given.
// Each marker is read from the screen's own markup at the line named beside it.
export const SCREENS = [
  { name: 'app', file: 'App.svelte', tab: null, marker: { selector: 'nav.nav-tabs button.tab' } }, // App.svelte:427-486
  { name: 'projectform', file: 'ProjectForm.svelte', tab: 'Dashboard', marker: { selector: 'h3', text: 'From a folder' } }, // ProjectForm.svelte:284
  { name: 'projectlist', file: 'ProjectList.svelte', tab: 'Dashboard', marker: { selector: 'h2', text: 'Agent deploy' } }, // ProjectList.svelte:1073
  { name: 'workspacelist', file: 'WorkspaceList.svelte', tab: 'Dashboard', marker: { selector: 'h2', text: 'Workspaces' } }, // WorkspaceList.svelte:238
  { name: 'runtimesettings', file: 'RuntimeSettings.svelte', tab: 'Settings', marker: { selector: 'h2', text: 'Settings' } }, // RuntimeSettings.svelte:607
  { name: 'memoryview', file: 'MemoryView.svelte', tab: 'Memory', marker: { selector: 'button', text: 'Back up now' } }, // React: packages/screens/src/Memory.tsx:351
  { name: 'fieldview', file: 'FieldView.svelte', tab: 'Reporting', marker: { selector: 'label.screen-check', text: 'Go silent about failures' } }, // React: Reporting.tsx:87
  { name: 'seatsview', file: 'SeatsView.svelte', tab: 'Seats', marker: { selector: 'div.screen' } }, // React: packages/screens/src/Seats.tsx:165
  { name: 'workflowview', file: 'WorkflowView.svelte', tab: 'Workflow', marker: { selector: '.wf-org' } }, // React: packages/screens/src/Workflow.tsx:130
  { name: 'enginebar', file: 'EngineBar.svelte', tab: null, marker: { selector: 'footer.engine-bar' } }, // EngineBar.svelte:35-37
  { name: 'editorupdateprompt', file: 'EditorUpdatePrompt.svelte', tab: null, marker: { selector: '.editor-card' } }, // EditorUpdatePrompt.svelte:72
  { name: 'contextmenu', file: 'ContextMenu.svelte', tab: 'Dashboard', marker: { selector: '.context-menu[role=menu]' } }, // ContextMenu.svelte:59
  { name: 'aboutmodal', file: 'AboutModal.svelte', tab: 'Help', marker: { selector: '[role=dialog] h2', text: 'About jawata-studio' } }, // AboutModal.svelte:34-36
  { name: 'confirmdialog', file: 'ConfirmDialog.svelte', tab: 'Dashboard', marker: { selector: '.confirm-card' } }, // ConfirmDialog.svelte:31
  { name: 'helpview', file: 'HelpView.svelte', tab: 'Help', marker: { selector: 'h2', text: 'Help & Documentation' } }, // HelpView.svelte:27
  { name: 'startupproblem', file: 'StartupProblem.svelte', tab: null, marker: { selector: '[role=alert] h1', text: 'jawata-studio could not read its settings' } }, // StartupProblem.svelte:8-9
];

// The same screens in the order they are read: the editor-update prompt is last, because it is the one screen whose marker only
// appears once the check has turned the prompt on (the stand-in holds it back until then). The other entries keep their order.
export function screensInReadingOrder(screens) {
  const rest = screens.filter((screen) => screen.name !== 'editorupdateprompt');
  return [...rest, ...screens.filter((screen) => screen.name === 'editorupdateprompt')];
}

// The text typed into the command palette to open the Screens view, and the text of the view's part header.
export const SCREENS_VIEW_QUERY = 'Focus on Jawata Screens View';
export const SCREENS_VIEW_HEADER = 'Jawata Screens';

// The Screens page was not found: the point names the screen, and the frame addresses the driver saw are listed.
export function noPageReading(name, frameUrls) {
  const frames = frameUrls.length === 0 ? '(none)' : frameUrls.join(' ');
  return verdict(`screen-${name}`, `the Screens page frame was not found, no frame holds nav.nav-tabs; frames: ${frames}`);
}

// The screens with no way in from the page, or no way in that writes nothing: their exact line when the marker is not found.
const NO_WAY_IN = {
  startupproblem: 'no way in from the page: StartupProblem',
  editorupdateprompt: 'not reachable without a write: EditorUpdatePrompt',
  enginebar: 'not reachable without a write: EngineBar',
  confirmdialog: 'not reachable without a write: ConfirmDialog (no enabled "Delete all workspaces" control, or it opened no dialog)',
};

const baseName = (file) => file.replace(/\.svelte$/, '');

// The failure a found screen's frame text shows, or null when it shows content.
function failureIn(name, rawText, placeholders = []) {
  const text = withoutPlaceholders(rawText, placeholders);
  if (name === 'runtimesettings' && text.includes('Loading settings...')) {
    return 'the runtimesettings screen shows "Loading settings..."';
  }
  const phrase = EMPTY_PHRASES.find((candidate) => text.includes(candidate));
  if (phrase !== undefined) return `the ${baseName(SCREENS.find((s) => s.name === name).file)} screen shows the empty state "${phrase}"`;
  if (text.includes(ERROR_MARKER)) return `the ${baseName(SCREENS.find((s) => s.name === name).file)} screen shows the error "${ERROR_MARKER}"`;
  return null;
}

// The screens whose tab shows the React copy in packages/screens/src, not the Svelte file.
const REACT_COPY = new Set(['memoryview', 'fieldview', 'seatsview', 'workflowview']);

// The texts a tab shows while it has not loaded its content.
const STUCK_TEXTS = ['Could not read', 'Loading seats', 'Loading the workflow', 'Loading settings'];

// screen-<name>: `seen` is {found, text, areaText?}: found is whether the driver found the marker, text is the frame text it read,
// areaText (optional) is the text of the page's main area for the active tab.
export function screenReading(name, seen) {
  const screen = SCREENS.find((candidate) => candidate.name === name);
  if (screen === undefined) throw new Error(`no studio screen named ${name}`);
  if (!seen.found) {
    if (NO_WAY_IN[name] !== undefined) return verdict(`screen-${name}`, NO_WAY_IN[name]);
    const where = screen.tab === null ? 'outside the tabs' : `on the ${screen.tab} tab`;
    const marker = screen.marker.text === undefined ? screen.marker.selector : `${screen.marker.selector} reading "${screen.marker.text}"`;
    if (seen.areaText === undefined) {
      return verdict(`screen-${name}`, `${baseName(screen.file)}: ${marker} not found ${where}; read "${seen.text.slice(0, 80)}"`);
    }
    const copy = REACT_COPY.has(name) ? 'React copy' : 'Svelte file';
    return verdict(`screen-${name}`, `${baseName(screen.file)} (${copy}): ${marker} not found ${where}; the tab shows "${seen.areaText.slice(0, 120)}"`);
  }
  const stuck = seen.areaText === undefined ? undefined : STUCK_TEXTS.find((candidate) => seen.areaText.includes(candidate));
  if (stuck !== undefined) return verdict(`screen-${name}`, `the ${baseName(screen.file)} screen shows "${stuck}"`);
  return verdict(`screen-${name}`, failureIn(name, seen.text, seen.placeholders ?? []));
}
