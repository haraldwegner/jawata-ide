// Pure readers of the Screens window check (screens-check.mjs). Each returns `READ <name>: ok` or `READ <name>: FAIL <what was read>`.
// Pure: no page, no file, no process. screens-check.mjs reads the window and passes the readings here.

// The verdict line, the same shape as the readers of java-reads.mjs.
const verdict = (name, failure) => (failure === null ? `READ ${name}: ok` : `READ ${name}: FAIL ${failure}`);

// The tab labels of the Screens page, in the order of App.svelte (lines 427-486).
// Comments is optional: it shows only when hostScreens.comments is true.
export const SCREEN_TABS = {
  required: ['Dashboard', 'Memory', 'Reporting', 'Seats', 'Workflow', 'Settings', 'Help'],
  optional: ['Comments'],
};

// screen-tabs: every required label is present; Comments may or may not be present.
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

// screen-empty: the frame text of a screen holds none of the empty-state phrases (the screen has content).
export function screenEmptyReading(screenName, frameText) {
  const phrase = EMPTY_PHRASES.find((candidate) => frameText.includes(candidate));
  return verdict('screen-empty', phrase === undefined ? null : `the ${screenName} screen shows the empty state "${phrase}"`);
}

// The error marker of mount.tsx (line 32): the banner error class and the no-screen sentence.
const ERROR_MARKER = 'jawata has no screen named';

// screen-error: the frame text of a screen holds no error marker.
export function screenErrorReading(screenName, frameText) {
  return verdict('screen-error', frameText.includes(ERROR_MARKER) ? `the ${screenName} screen shows the error "${ERROR_MARKER}"` : null);
}
