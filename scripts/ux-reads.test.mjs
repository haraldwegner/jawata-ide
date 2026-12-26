// The window check's readers: each reading of ux-check.mjs judged on samples, one ok and one FAIL, with the text of what was read in the FAIL line.
// Every test makes its folders under /tmp and removes them; none runs a file or reads process.env.PATH.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  READ_NAMES,
  leftRowReading,
  backgroundReading,
  titleAboutReading,
  explorerReading,
  editorWidthWithLeftHidden,
  removedNamesReading,
  formatReading,
  themeReading,
  markdownReading,
  wizardTextReading,
  sprintReading,
  headingReading,
  tabColourReading,
  uxLaunchEnvironment,
  controlKeyEvents,
  diagLine,
  menuItemIn,
  markdownDiagLine,
  wizardDiagLine,
  wizardPageOf,
  wizardTitledButtonsOf,
  paintedColour,
  screensErrorReading,
  screensButtonsReading,
  wizardTitlesReading,
} from './ux-reads.mjs';
import { makeStandInPath } from './agent-path.mjs';

test('READ_NAMES lists the fifteen readings in order, the three new ones last', () => {
  assert.equal(READ_NAMES.length, 15);
  assert.deepEqual(READ_NAMES.slice(-3), ['ux-screens-error', 'ux-screens-buttons', 'ux-wizard-titles']);
});

test('screensErrorReading FAILs a frame text with studio door and names it', () => {
  const line = screensErrorReading({ frameText: 'No engine. studio door is closed' });
  assert.ok(line.startsWith('READ ux-screens-error: FAIL '), line);
  assert.ok(line.includes('studio door'), line);
});

test('screensErrorReading FAILs a frame text with getDashboard and names it', () => {
  const line = screensErrorReading({ frameText: 'getDashboard failed' });
  assert.ok(line.startsWith('READ ux-screens-error: FAIL '), line);
  assert.ok(line.includes('getDashboard'), line);
});

test('screensErrorReading is ok on the no-engine line', () => {
  assert.equal(screensErrorReading({ frameText: 'jawata is not installed or not running' }), 'READ ux-screens-error: ok');
});

test('screensButtonsReading FAILs a button of the browser default grey and names its text', () => {
  const line = screensButtonsReading({ buttons: [{ text: 'Comments', background: 'rgb(239, 239, 239)' }] });
  assert.ok(line.startsWith('READ ux-screens-buttons: FAIL '), line);
  assert.ok(line.includes('Comments'), line);
});

test('screensButtonsReading is ok for buttons in the theme colour', () => {
  assert.equal(screensButtonsReading({ buttons: [{ text: 'Comments', background: 'rgb(30, 31, 34)' }] }), 'READ ux-screens-buttons: ok');
});

test('screensButtonsReading FAILs an empty button list with no button in the Screens frame', () => {
  assert.equal(screensButtonsReading({ buttons: [] }), 'READ ux-screens-buttons: FAIL no button in the Screens frame');
});

test('wizardTitlesReading is ok when both buttons carry a title', () => {
  assert.equal(wizardTitlesReading({ buttons: [{ text: 'Install or update jawata', title: 'Install' }, { text: 'Update the IDE', title: 'Update' }] }), 'READ ux-wizard-titles: ok');
});

test('wizardTitlesReading FAILs an empty title and names the button', () => {
  const line = wizardTitlesReading({ buttons: [{ text: 'Install or update jawata', title: 'Install' }, { text: 'Update the IDE', title: '' }] });
  assert.ok(line.startsWith('READ ux-wizard-titles: FAIL '), line);
  assert.ok(line.includes('Update the IDE'), line);
});

test('wizardTitlesReading FAILs a missing button and names it', () => {
  const line = wizardTitlesReading({ buttons: [{ text: 'Install or update jawata', title: 'Install' }] });
  assert.ok(line.startsWith('READ ux-wizard-titles: FAIL '), line);
  assert.ok(line.includes('Update the IDE'), line);
});

test('the point texts of scripts/ux-check.mjs name the three new readings', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('ux-screens-error'), 'the driver does not name ux-screens-error');
  assert.ok(text.includes('ux-screens-buttons'), 'the driver does not name ux-screens-buttons');
  assert.ok(text.includes('ux-wizard-titles'), 'the driver does not name ux-wizard-titles');
});

test('ux-1 is ok when every tab is shown and no overflow menu is shown', () => {
  assert.equal(leftRowReading({ tabs: [{ label: 'Explorer', hidden: false }, { label: 'Chat', hidden: false }], overflowShown: false }), 'READ ux-1: ok');
});

test('ux-1 FAILs and names a hidden tab', () => {
  const line = leftRowReading({ tabs: [{ label: 'Explorer', hidden: false }, { label: 'Chat', hidden: true }], overflowShown: false });
  assert.ok(line.startsWith('READ ux-1: FAIL '), line);
  assert.ok(line.includes('Chat'), line);
});

test('ux-2 is ok when the left and bottom panels have the colour of the main panel', () => {
  assert.equal(backgroundReading({ main: 'rgb(30, 31, 34)', left: 'rgb(30, 31, 34)', bottom: 'rgb(30, 31, 34)' }), 'READ ux-2: ok');
});

test('ux-2 FAILs rgb(24,24,24) against the main panel rgb(30,31,34) and names both', () => {
  const line = backgroundReading({ main: 'rgb(30, 31, 34)', left: 'rgb(24, 24, 24)', bottom: 'rgb(30, 31, 34)' });
  assert.ok(line.startsWith('READ ux-2: FAIL '), line);
  assert.ok(line.includes('rgb(24,24,24)') || line.includes('rgb(24, 24, 24)'), line);
  assert.ok(line.includes('rgb(30,31,34)') || line.includes('rgb(30, 31, 34)'), line);
});

const CLEAN_TITLE = {
  slotImage: 'url("icon.svg")',
  packageVersion: '1.2.3',
  welcome: { mark: true, letterTile: false, text: 'Welcome. Version: 1.2.3' },
  about: { mark: true, letterTile: false, text: 'About jawata. Version: 1.2.3' },
};

test('ux-5 is ok when the slot has an image, both pages show the mark and the version line matches', () => {
  assert.equal(titleAboutReading(CLEAN_TITLE), 'READ ux-5: ok');
});

test('ux-5 FAILs an empty title-bar slot image', () => {
  const line = titleAboutReading({ ...CLEAN_TITLE, slotImage: '' });
  assert.ok(line.startsWith('READ ux-5: FAIL '), line);
  assert.ok(line.includes('slot'), line);
});

test('ux-5 FAILs a page that shows the j letter tile', () => {
  const line = titleAboutReading({ ...CLEAN_TITLE, about: { mark: true, letterTile: true, text: 'About jawata. Version: 1.2.3' } });
  assert.ok(line.startsWith('READ ux-5: FAIL '), line);
  assert.ok(line.includes('letter'), line);
});

test('ux-5 FAILs a 0.0.0 text on the welcome page', () => {
  const line = titleAboutReading({ ...CLEAN_TITLE, welcome: { mark: true, letterTile: false, text: 'Welcome. Version: 0.0.0' } });
  assert.ok(line.startsWith('READ ux-5: FAIL '), line);
  assert.ok(line.includes('0.0.0'), line);
});

test('ux-5 passes a Version: 1.2.3 line when the package version is 1.2.3', () => {
  assert.equal(titleAboutReading({ ...CLEAN_TITLE, about: { mark: true, letterTile: false, text: 'About jawata. Version: 1.2.3' } }), 'READ ux-5: ok');
});

test('ux-5 passes an absent version line when the package version is 0.0.0', () => {
  const quiet = { slotImage: 'url("icon.svg")', packageVersion: '0.0.0', welcome: { mark: true, letterTile: false, text: 'Welcome.' }, about: { mark: true, letterTile: false, text: 'About jawata.' } };
  assert.equal(titleAboutReading(quiet), 'READ ux-5: ok');
});

test('ux-5 FAILs an @theia extension name in the About text', () => {
  const line = titleAboutReading({ ...CLEAN_TITLE, about: { mark: true, letterTile: false, text: 'About jawata. Version: 1.2.3 @theia/core' } });
  assert.ok(line.startsWith('READ ux-5: FAIL '), line);
  assert.ok(line.includes('@theia/'), line);
});

// Six left tabs in one row, each 44 px wide and 48 px high, none hidden; the editor is the 1094 px of the window less the right bar and margins.
const TABS_IN_ROW = [0, 1, 2, 3, 4, 5].map((i) => ({ label: `tab ${i}`, hidden: false, top: 0, width: 44, height: 48 }));
const withTab = (index, change) => TABS_IN_ROW.map((tab, i) => (i === index ? { ...tab, ...change } : tab));
const EXPLORER_INPUTS = {
  explorerShown: true,
  leftHasContent: true,
  leftHiddenWidth: 0,
  editorHidden: 1094,
  innerWidth: 1400,
  rightBarWidth: 300,
  margins: 6,
  tabsAfterToggle: TABS_IN_ROW,
};

test('editorWidthWithLeftHidden is the window width less the right bar and the margins', () => {
  assert.equal(editorWidthWithLeftHidden({ innerWidth: 1400, rightBarWidth: 300, margins: 6 }), 1094);
});

test('ux-9 is ok for a hidden left bar, an editor of 1094 px and six tabs in one row', () => {
  assert.equal(explorerReading(EXPLORER_INPUTS), 'READ ux-9: ok');
});

test('ux-9 FAILs a left side bar that is not hidden after the fold and names it', () => {
  const line = explorerReading({ ...EXPLORER_INPUTS, leftHiddenWidth: 353 });
  assert.ok(line.startsWith('READ ux-9: FAIL '), line);
  assert.ok(line.includes('is not hidden'), line);
});

test('ux-9 FAILs an editor of 1000 px against the expected 1094 and names both', () => {
  const line = explorerReading({ ...EXPLORER_INPUTS, editorHidden: 1000 });
  assert.ok(line.startsWith('READ ux-9: FAIL '), line);
  assert.ok(line.includes('is 1000 px wide'), line);
  assert.ok(line.includes('expected 1094'), line);
});

test('ux-9 is ok for an editor 2 px wider than expected and FAILs one 3 px wider', () => {
  assert.equal(explorerReading({ ...EXPLORER_INPUTS, editorHidden: 1096 }), 'READ ux-9: ok');
  assert.ok(explorerReading({ ...EXPLORER_INPUTS, editorHidden: 1097 }).startsWith('READ ux-9: FAIL '));
});

test('ux-9 FAILs an empty tab list and names the tabs not shown in one row', () => {
  const line = explorerReading({ ...EXPLORER_INPUTS, tabsAfterToggle: [] });
  assert.ok(line.startsWith('READ ux-9: FAIL '), line);
  assert.ok(line.includes('not all shown in one row'), line);
});

test('ux-9 FAILs a left tab that is hidden and names the tabs not shown in one row', () => {
  const line = explorerReading({ ...EXPLORER_INPUTS, tabsAfterToggle: withTab(2, { hidden: true }) });
  assert.ok(line.includes('not all shown in one row'), line);
});

test('ux-9 FAILs a left tab of width 0 and names the tabs not shown in one row', () => {
  const line = explorerReading({ ...EXPLORER_INPUTS, tabsAfterToggle: withTab(2, { width: 0 }) });
  assert.ok(line.includes('not all shown in one row'), line);
});

test('ux-9 FAILs a left tab of height 0 and names the tabs not shown in one row', () => {
  const line = explorerReading({ ...EXPLORER_INPUTS, tabsAfterToggle: withTab(4, { height: 0 }) });
  assert.ok(line.includes('not all shown in one row'), line);
});

test('ux-9 FAILs tabs whose tops are 0 and 48 and names the tabs not shown in one row', () => {
  const line = explorerReading({ ...EXPLORER_INPUTS, tabsAfterToggle: withTab(1, { top: 48 }) });
  assert.ok(line.includes('not all shown in one row'), line);
});

test('ux-9 FAILs an empty left panel at first start and names it', () => {
  const line = explorerReading({ ...EXPLORER_INPUTS, leftHasContent: false });
  assert.ok(line.startsWith('READ ux-9: FAIL '), line);
  assert.ok(line.includes('empty at first start'), line);
});

test('ux-2 FAILs a run whose terminal did not open, even with three equal colours', () => {
  const line = backgroundReading({ main: 'rgb(30, 31, 34)', left: 'rgb(30, 31, 34)', bottom: 'rgb(30, 31, 34)', terminalOpened: false });
  assert.ok(line.startsWith('READ ux-2: FAIL '), line);
  assert.ok(line.includes('the terminal did not open'), line);
});

test('scripts/ux-check.mjs opens Terminal through the menu bar before the ux-2 point and waits for its element, with no palette command', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const ux2 = pointText(text, 'ux-2: the colours', "point(results, 'ux-2'");
  for (const part of ['menuItemIn(', "'Terminal'", "'New Terminal'", 'waitForSelector(', 'WAIT.docMs']) {
    assert.ok(ux2.includes(part), `the ux-2 block does not contain ${part}`);
  }
  assert.ok(ux2.includes('DIAG ux-2: no terminal element appeared within 15 seconds'), 'the ux-2 block does not print the no-terminal line');
  assert.equal(ux2.includes('Terminal: Create New Terminal'), false, 'the ux-2 block still opens the terminal from the palette');
});

test('the ux-2 block wraps the menu steps in a try that prints one DIAG line when the terminal did not open', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const ux2 = pointText(text, 'ux-2: the colours', "point(results, 'ux-2'");
  const terminal = ux2.slice(ux2.indexOf('The terminal is opened through'));
  const tryAt = terminal.indexOf('try {');
  assert.ok(tryAt >= 0, 'the terminal block has no try {');
  assert.ok(tryAt < terminal.indexOf('menuItemIn('), 'the try does not come before the first menuItemIn(');
  assert.ok(ux2.includes('catch (error)'), 'the ux-2 block has no catch (error)');
  assert.ok(ux2.includes('DIAG ux-2: the terminal did not open: ${error.message}'), 'the ux-2 block does not print the one-line DIAG for a failed menu step');
  assert.ok(ux2.includes('DIAG ux-2: no terminal element appeared within 15 seconds'), 'the ux-2 block lost the no-terminal line');
});

test('the ux-9 point of scripts/ux-check.mjs clicks the Explorer tab once, presses Ctrl+B and drags no sash', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const ux9 = pointText(text, "'ux-9'", "'ux-removed'");
  assert.equal(ux9.split("page.click('#shell-tab-explorer-view-container')").length - 1, 1, 'the ux-9 point does not click the Explorer tab once');
  assert.ok(ux9.includes("page.keyboard.press('b')"), 'the ux-9 point does not press b with Ctrl held');
  for (const gone of ['mouse.down', 'nextElementSibling', 'strayHeaderVisible']) {
    assert.equal(ux9.includes(gone), false, `the ux-9 point still contains ${gone}`);
  }
});

test('explorerReading in ux-reads.mjs calls editorWidthWithLeftHidden', () => {
  const text = readFileSync(new URL('./ux-reads.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('editorWidthWithLeftHidden('), 'explorerReading does not call editorWidthWithLeftHidden(');
});

test('paintedColour answers the first colour that is not transparent, nearest first', () => {
  assert.equal(paintedColour(['rgba(0, 0, 0, 0)', 'transparent', 'rgb(30, 31, 34)']), 'rgb(30, 31, 34)');
  assert.equal(paintedColour(['rgb(24, 24, 24)', 'rgb(30, 31, 34)']), 'rgb(24, 24, 24)');
  assert.equal(paintedColour(['transparent', 'rgba(0,0,0,0)']), 'transparent');
});

test('ux-2 run on the measured sample prints FAIL naming rgb(24, 24, 24)', () => {
  const line = backgroundReading({
    main: paintedColour(['rgb(30, 31, 34)']),
    left: paintedColour(['rgb(24, 24, 24)', 'rgb(30, 31, 34)']),
    bottom: paintedColour(['rgb(30, 31, 34)']),
  });
  assert.ok(line.startsWith('READ ux-2: FAIL '), line);
  assert.ok(line.includes('rgb(24, 24, 24)'), line);
});

test('ux-2 run with every colour rgb(30,31,34) prints ok', () => {
  const line = backgroundReading({
    main: paintedColour(['rgb(30, 31, 34)']),
    left: paintedColour(['rgba(0, 0, 0, 0)', 'rgb(30, 31, 34)']),
    bottom: paintedColour(['transparent', 'rgb(30, 31, 34)']),
  });
  assert.equal(line, 'READ ux-2: ok');
});

test('the ux-2 point of scripts/ux-check.mjs reads the element at the panel middle with elementFromPoint and paintedColour', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const ux2 = pointText(text, 'const paintedAt', "'ux-5'");
  assert.ok(ux2.includes('elementFromPoint'), 'the ux-2 point does not call elementFromPoint');
  assert.ok(ux2.includes('paintedColour('), 'the ux-2 point does not call paintedColour');
});

test('wizardTextReading collapses every run of whitespace, line breaks and non-breaking spaces included, before it looks', () => {
  assert.equal(wizardTextReading({ pageText: 'jawata is not installed\nor\u00a0not  running\njawata\nInstall or update jawata\nUpdate the IDE', buttons: ['Install or update jawata', 'Update the IDE'] }), 'READ ux-wizard: ok');
});

test('wizardTextReading accepts the frame text the third window run measured, with the button', () => {
  assert.equal(wizardTextReading({ pageText: 'jawata is not installed or not running jawata Install or update jawata Update th', buttons: ['Install or update jawata'] }), 'READ ux-wizard: ok');
});

test('wizardTextReading still FAILs a page with javaStatus, and a page without the line', () => {
  const secret = wizardTextReading({ pageText: 'jawata is not installed\nor not running\njavaStatus', buttons: ['Install or update jawata'] });
  assert.ok(secret.startsWith('READ ux-wizard: FAIL ') && secret.includes('javaStatus'), secret);
  const missing = wizardTextReading({ pageText: 'Something else', buttons: ['Install or update jawata'] });
  assert.ok(missing.startsWith('READ ux-wizard: FAIL ') && missing.includes('jawata is not installed or not running'), missing);
});

test('ux-removed is ok when none of the three names is found', () => {
  assert.equal(removedNamesReading({ statusBar: 'Ready', rightBar: 'Outline', leftBar: 'Explorer Chat' }), 'READ ux-removed: ok');
});

test('ux-removed FAILs each of the three names when found', () => {
  assert.ok(removedNamesReading({ statusBar: 'Collaborate Ready', rightBar: 'Outline', leftBar: 'Explorer' }).includes('Collaborate'));
  assert.ok(removedNamesReading({ statusBar: 'Ready', rightBar: 'Memory Inspector', leftBar: 'Explorer' }).includes('Memory Inspector'));
  assert.ok(removedNamesReading({ statusBar: 'Ready', rightBar: 'Outline', leftBar: 'Testing' }).includes('Testing'));
  assert.ok(removedNamesReading({ statusBar: 'Collaborate', rightBar: 'Outline', leftBar: 'Explorer' }).startsWith('READ ux-removed: FAIL '));
});

test('ux-format FAILs a Format list with Files and no Markdown files, and passes Markdown files', () => {
  assert.ok(formatReading({ formatItems: ['Files', 'Other'] }).startsWith('READ ux-format: FAIL '));
  assert.equal(formatReading({ formatItems: ['Markdown files', 'Other'] }), 'READ ux-format: ok');
});

test('ux-theme passes jawata-ultra once and FAILs jawata-ultra jawata-ultra', () => {
  assert.equal(themeReading({ rows: ['jawata-ultra', 'Dark Modern'] }), 'READ ux-theme: ok');
  const line = themeReading({ rows: ['jawata-ultra jawata-ultra', 'Dark Modern'] });
  assert.ok(line.startsWith('READ ux-theme: FAIL '), line);
  assert.ok(line.includes('jawata-ultra jawata-ultra'), line);
});

test('ux-markdown passes Markdown and FAILs Plain Text', () => {
  assert.equal(markdownReading({ languageItem: 'Markdown' }), 'READ ux-markdown: ok');
  const line = markdownReading({ languageItem: 'Plain Text' });
  assert.ok(line.startsWith('READ ux-markdown: FAIL '), line);
  assert.ok(line.includes('Plain Text'), line);
});

test('ux-wizard passes the required text and button, and FAILs a page that shows javaStatus', () => {
  assert.equal(wizardTextReading({ pageText: 'jawata is not installed or not running', buttons: ['Install or update jawata'] }), 'READ ux-wizard: ok');
  const line = wizardTextReading({ pageText: 'jawata is not installed or not running javaStatus: the studio door was not found', buttons: ['Install or update jawata'] });
  assert.ok(line.startsWith('READ ux-wizard: FAIL '), line);
  assert.ok(line.includes('javaStatus'), line);
});

test('ux-sprint passes a view part named Jawata Sprint Manager and FAILs without it', () => {
  assert.equal(sprintReading({ parts: ['Explorer', 'Jawata Sprint Manager'] }), 'READ ux-sprint: ok');
  assert.ok(sprintReading({ parts: ['Explorer'] }).startsWith('READ ux-sprint: FAIL '));
});

test('ux-heading passes jawata-ide and FAILs jawata-studio', () => {
  assert.equal(headingReading({ heading: 'jawata-ide' }), 'READ ux-heading: ok');
  const line = headingReading({ heading: 'jawata-studio' });
  assert.ok(line.startsWith('READ ux-heading: FAIL '), line);
  assert.ok(line.includes('jawata-studio'), line);
});

test('ux-tabs passes theme colours and FAILs the default light colours', () => {
  const theme = { background: 'rgb(30, 31, 34)', color: 'rgb(204, 204, 204)' };
  assert.equal(tabColourReading({ button: theme, panel: theme }), 'READ ux-tabs: ok');
  const line = tabColourReading({ button: { background: 'rgb(239, 239, 239)', color: 'rgb(0, 0, 0)' }, panel: theme });
  assert.ok(line.startsWith('READ ux-tabs: FAIL '), line);
});

test('the launch environment of the window check refuses a real claude file on the stand-in folder, naming its path', () => {
  const root = mkdtempSync('/tmp/ux-real-');
  try {
    const standIn = join(root, 'standin-bin');
    mkdirSync(standIn, { recursive: true });
    const realFile = join(standIn, 'claude');
    writeFileSync(realFile, '');
    const home = join(root, 'home');
    mkdirSync(home, { recursive: true });
    assert.throws(() => uxLaunchEnvironment({ PATH: '/usr/bin' }, { home, standIn }), (err) => err.message.includes(realFile));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the launch environment of the window check with the stand-in folder of makeStandInPath answers PATH equal to that folder', () => {
  const root = mkdtempSync('/tmp/ux-ok-');
  try {
    const home = join(root, 'home');
    mkdirSync(home, { recursive: true });
    const standIn = makeStandInPath(root);
    const env = uxLaunchEnvironment({ PATH: '/usr/bin' }, { home, standIn });
    assert.equal(env.PATH, standIn);
    assert.equal(env.HOME, home);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('scripts/ux-check.mjs names the twelve READ names, the folder /tmp/28l-ux-u1/ and assertNoRealAgent', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  for (const name of READ_NAMES) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
  assert.ok(text.includes('/tmp/28l-ux-u1/'), 'the driver does not write to /tmp/28l-ux-u1/');
  assert.ok(text.includes('assertNoRealAgent'), 'the driver does not call assertNoRealAgent');
});

test('scripts/ux-check.mjs writes note.md and opens it through Open File, with the open pop-up helpers, before the ux-markdown reading', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('note.md'), 'the driver does not name note.md');
  assert.ok(text.includes('Open File'), 'the driver does not run the Open File command');
  assert.ok(text.includes('acceptButtonIn'), 'the driver does not press the Open button through acceptButtonIn');
  assert.ok(text.includes('dialogClosed'), 'the driver does not wait for the pop-up to close through dialogClosed');
  assert.ok(text.indexOf('note.md') < text.indexOf('markdownReading('), 'note.md is not opened before the ux-markdown reading');
});

// The text of ux-check.mjs from the first marker to the second, for the point between two readings.
function pointText(text, from, to) {
  const start = text.indexOf(from);
  assert.ok(start >= 0, `the driver has no ${from}`);
  const end = text.indexOf(to, start);
  assert.ok(end > start, `the driver has no ${to} after ${from}`);
  return text.slice(start, end);
}

test('controlKeyEvents answers two events for Ctrl+b: keyDown then keyUp, modifiers 2, key b, code KeyB, virtual key 66', () => {
  const events = controlKeyEvents('b', 'KeyB', 66);
  assert.equal(events.length, 2);
  assert.equal(events[0].type, 'keyDown');
  assert.equal(events[1].type, 'keyUp');
  for (const event of events) {
    assert.equal(event.modifiers, 2);
    assert.equal(event.key, 'b');
    assert.equal(event.code, 'KeyB');
    assert.equal(event.windowsVirtualKeyCode, 66);
  }
});

// Replaced in window2: the key event did not fold the side bar, so ux-9 folds it by a click on its Explorer tab (see the ux-9 test below).

test('scripts/ux-check.mjs WAIT holds docMs and dialogMs, and the Open File path field handles the toggle and focuses the field', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const waitLine = text.split('\n').find((line) => line.startsWith('const WAIT = '));
  assert.ok(waitLine !== undefined, 'the driver has no WAIT object');
  assert.ok(waitLine.includes('docMs'), 'WAIT has no docMs');
  assert.ok(waitLine.includes('dialogMs'), 'WAIT has no dialogMs');
  const markdown = pointText(text, "'ux-markdown'", "'ux-wizard'");
  assert.ok(markdown.includes('.theia-LocationInputToggle'), 'the Open File step does not press the location toggle');
  assert.ok(markdown.includes('page.focus('), 'the Open File step does not focus the path field');
});

test('scripts/ux-check.mjs ux-format unfolds the Screens view and reads the Format list from the frames of the Comments and Open buttons', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const format = pointText(text, "'ux-format'", "'ux-theme'");
  assert.ok(format.includes('unfoldScreensView('), 'the ux-format point does not unfold the Screens view');
  assert.ok(format.includes("frameWithButton(page, 'Comments')"), 'the ux-format point does not find the Comments frame');
  assert.ok(format.includes("frameWithButton(page, 'Open…')"), 'the ux-format point does not find the Open frame');
  assert.equal(format.includes('.dialog select option, .dialog .select-items li'), false, 'the ux-format point still reads the old selector');
});

test('scripts/ux-check.mjs ux-wizard unfolds the wizard part, finds its frame by button and does not use the palette command', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const wizard = pointText(text, "'ux-wizard'", "'ux-sprint'");
  assert.ok(wizard.includes(':jawataChat.wizard'), 'the ux-wizard point does not name the wizard part');
  assert.equal(wizard.includes('WIZARD_COMMAND_LABEL'), false, 'the ux-wizard point still opens the wizard through the palette command');
});

test('scripts/ux-check.mjs ux-heading unfolds the Screens view, finds its frame by the Comments button and does not read the old selector', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const heading = pointText(text, "'ux-heading'", "'ux-tabs'");
  assert.ok(heading.includes('unfoldScreensView('), 'the ux-heading point does not unfold the Screens view');
  assert.ok(heading.includes("frameWithButton(page, 'Comments')"), 'the ux-heading point does not find the Comments frame');
  assert.equal(heading.includes('.screen h2, .screen h1'), false, 'the ux-heading point still reads the old selector');
});

const BOX = { width: 48, height: 300, display: 'flex', visibility: 'visible', position: 'static' };
const DIAG_TAB = (id, hidden) => ({ id, hidden, width: 48, height: 48 });
const DIAG_SAMPLE = {
  start: { panel: { width: 432, height: 600, style: 'width: 432px;' }, strip: BOX, bar: BOX, tabs: [DIAG_TAB('a', false), DIAG_TAB('b', false), DIAG_TAB('c', true)] },
  afterExplorer: { panel: { width: 432, height: 600, style: 'width: 432px;' }, strip: BOX, bar: BOX, tabs: [DIAG_TAB('a', false), DIAG_TAB('b', false), DIAG_TAB('c', false)] },
};

test('diagLine answers one line that starts with DIAG ux-1: and parses back to the same sample', () => {
  const line = diagLine(DIAG_SAMPLE);
  assert.ok(line.startsWith('DIAG ux-1: '), line);
  assert.equal(line.includes('\n'), false, 'the line holds a line break');
  assert.deepEqual(JSON.parse(line.slice('DIAG ux-1: '.length)), DIAG_SAMPLE);
});

test('diagLine keeps a missing bar and strip as null in the line and still parses back', () => {
  const sample = { start: { ...DIAG_SAMPLE.start, bar: null, strip: null }, afterExplorer: DIAG_SAMPLE.afterExplorer };
  const line = diagLine(sample);
  assert.ok(line.includes('"bar":null'), line);
  assert.ok(line.includes('"strip":null'), line);
  assert.deepEqual(JSON.parse(line.slice('DIAG ux-1: '.length)), sample);
});

test('diagLine keeps the id, hidden, width and height of a hidden Explorer tab', () => {
  const sample = { start: { ...DIAG_SAMPLE.start, tabs: [{ id: 'shell-tab-explorer-view-container', hidden: true, width: 0, height: 0 }] }, afterExplorer: DIAG_SAMPLE.afterExplorer };
  const parsed = JSON.parse(diagLine(sample).slice('DIAG ux-1: '.length));
  assert.deepEqual(parsed.start.tabs[0], { id: 'shell-tab-explorer-view-container', hidden: true, width: 0, height: 0 });
});

test('scripts/ux-check.mjs holds diagLine, openExplorer(page) and the strip selector of the left side bar', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('diagLine('), 'the driver does not call diagLine');
  assert.ok(text.includes('openExplorer(page)'), 'the driver does not call openExplorer(page)');
  assert.ok(text.includes('#theia-left-content-panel .jawata-sidebar-strip'), 'the driver does not read the strip selector');
});

test('the ux-1 point of scripts/ux-check.mjs prints the DIAG line with diagLine and console.log', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const ux1 = pointText(text, "'ux-1'", 'ux-2:');
  assert.ok(ux1.includes('diagLine('), 'the ux-1 point does not call diagLine');
  assert.ok(ux1.includes('console.log('), 'the ux-1 point does not print the line');
});

const MENU_ITEMS = [
  { text: 'File Explorer', x: 0, y: 0, width: 10, height: 10 },
  { text: 'Open File...', x: 0, y: 10, width: 10, height: 10 },
  { text: 'Open Folder...', x: 0, y: 20, width: 10, height: 10 },
];

test('menuItemIn answers the item whose text starts with the given text, and null when none does', () => {
  assert.equal(menuItemIn(MENU_ITEMS, 'Open File').text, 'Open File...');
  assert.equal(menuItemIn(MENU_ITEMS, 'Save'), null);
});

test('markdownDiagLine starts with DIAG ux-markdown:, holds no line break and cuts the text to 200 characters', () => {
  const line = markdownDiagLine('x'.repeat(500));
  assert.ok(line.startsWith('DIAG ux-markdown: '), line);
  assert.equal(line.includes('\n'), false, 'the line holds a line break');
  assert.equal(line.slice('DIAG ux-markdown: '.length).length, 200);
});

test('wizardDiagLine prints each frame as id => text and joins them with a bar', () => {
  assert.equal(wizardDiagLine([{ id: 'a', text: 'x' }, { id: 'b', text: 'y' }]), 'DIAG ux-wizard: a => x | b => y');
});

test('wizardDiagLine cuts a frame text to 80 characters and turns line breaks into single spaces', () => {
  assert.equal(wizardDiagLine([{ id: 'a', text: 'x'.repeat(100) }]).slice('DIAG ux-wizard: a => '.length).length, 80);
  assert.equal(wizardDiagLine([{ id: 'a', text: 'p\nq' }]), 'DIAG ux-wizard: a => p q');
});

test('wizardDiagLine answers no frames for an empty array', () => {
  assert.equal(wizardDiagLine([]), 'DIAG ux-wizard: no frames');
});

test('scripts/ux-check.mjs ux-markdown finds its menu items with boxesOf and menuItemIn, prints markdownDiagLine, and not the palette', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const markdown = pointText(text, "'ux-markdown'", "'ux-wizard'");
  assert.ok(markdown.includes('boxesOf('), 'the ux-markdown point does not read its boxes with boxesOf');
  assert.ok(markdown.includes('menuItemIn('), 'the ux-markdown point does not find its menu item with menuItemIn');
  assert.ok(markdown.includes('markdownDiagLine('), 'the ux-markdown point does not print markdownDiagLine');
  assert.equal(markdown.includes("typePalette('Open File')"), false, 'the ux-markdown point still opens Open File from the palette');
  assert.ok(text.includes('.lm-MenuBar-item'), 'the driver does not click the menu bar');
});

test('scripts/ux-check.mjs ux-wizard prints wizardDiagLine of the page frames and keeps the wizard part selector', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const wizard = pointText(text, "'ux-wizard'", "'ux-sprint'");
  assert.ok(wizard.includes('wizardDiagLine('), 'the ux-wizard point does not call wizardDiagLine');
  assert.ok(wizard.includes('readFrames()'), 'the ux-wizard point does not read the frames with readFrames()');
  assert.ok(wizard.includes('console.log('), 'the ux-wizard point does not print the line');
  assert.ok(wizard.includes(':jawataChat.wizard'), 'the ux-wizard point lost its wizard part selector');
});

test('wizardPageOf collapses a frame with line breaks, doubled spaces and a non-breaking space, and its reading is ok', () => {
  const page = wizardPageOf([{ id: 'a', text: 'jawata is not  installed\u00a0or not\nrunning\n\nInstall or update jawata', buttons: ['Install or update jawata'] }]);
  assert.ok(page.pageText.includes('jawata is not installed or not running'), page.pageText);
  assert.equal(wizardTextReading(page), 'READ ux-wizard: ok');
});

test('wizardPageOf takes the page text of the frame that holds the line, and the buttons of every frame', () => {
  const page = wizardPageOf([
    { id: 'a', text: 'Install or update jawata', buttons: ['Install or update jawata'] },
    { id: 'b', text: 'jawata is not installed or not running', buttons: ['Update the IDE'] },
  ]);
  assert.equal(page.pageText, 'jawata is not installed or not running');
  assert.deepEqual(page.buttons, ['Install or update jawata', 'Update the IDE']);
  assert.equal(wizardTextReading(page), 'READ ux-wizard: ok');
});

test('a frame list with no line and no button gives an empty page text and a FAIL naming the line', () => {
  const page = wizardPageOf([{ id: 'a', text: 'Something else', buttons: [] }]);
  assert.equal(page.pageText, '');
  const line = wizardTextReading(page);
  assert.ok(line.startsWith('READ ux-wizard: FAIL '), line);
  assert.ok(line.includes('the page has no line'), line);
});

test('when the diagnostic line of the frames holds the no-engine line, the reading does not say the page has no line', () => {
  const samples = [
    [{ id: 'a', text: 'jawata is not installed or not running\n\nInstall or update jawata', buttons: ['Install or update jawata'] }],
    [{ id: 'a', text: 'jawata   is not  installed\u00a0or not running', buttons: [] }, { id: 'b', text: 'Install or update jawata', buttons: ['Install or update jawata'] }],
    [{ id: 'a', text: 'Welcome', buttons: [] }, { id: 'b', text: 'jawata is not installed\nor not running', buttons: ['Install or update jawata'] }],
  ];
  for (const frames of samples) {
    assert.ok(wizardDiagLine(frames).includes('jawata is not installed or not running'), wizardDiagLine(frames));
    assert.equal(wizardTextReading(wizardPageOf(frames)).includes('the page has no line'), false, wizardDiagLine(frames));
  }
});

test('scripts/ux-check.mjs ux-wizard reads one frames array for the log line and the reading, with no frameWithButton', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const wizard = pointText(text, "'ux-wizard'", "'ux-wizard-titles'");
  for (const part of ['wizardPageOf(', 'wizardDiagLine(', 'readFrames()', ':jawataChat.wizard']) {
    assert.ok(wizard.includes(part), `the ux-wizard point does not contain ${part}`);
  }
  assert.equal(wizard.includes('frameWithButton('), false, 'the ux-wizard point still finds its frame with frameWithButton');
});

const UNTITLED_INSTALL = [{ text: 'Install or update jawata', title: '' }];
const TITLED_BOTH = [{ text: 'Install or update jawata', title: 'Install' }, { text: 'Update the IDE', title: 'Update' }];

test('wizardTitledButtonsOf answers the titled buttons of the frame that holds the wizard line, not an Install-only frame before it', () => {
  const list = wizardTitledButtonsOf([
    { id: 'a', text: 'Install or update jawata', titled: UNTITLED_INSTALL },
    { id: 'b', text: 'jawata is not installed or not running', titled: TITLED_BOTH },
  ]);
  assert.deepEqual(list, TITLED_BOTH);
});

test('wizardTitledButtonsOf answers the frame with both titled buttons when no frame holds the line', () => {
  const list = wizardTitledButtonsOf([
    { id: 'a', text: 'Install or update jawata', titled: UNTITLED_INSTALL },
    { id: 'b', text: 'Welcome', titled: TITLED_BOTH },
  ]);
  assert.deepEqual(list, TITLED_BOTH);
});

test('wizardTitledButtonsOf answers the Install-only frame when it is the only frame with a wizard button', () => {
  assert.deepEqual(wizardTitledButtonsOf([{ id: 'a', text: 'Welcome', titled: UNTITLED_INSTALL }]), UNTITLED_INSTALL);
});

test('wizardTitledButtonsOf answers an empty list for no frames', () => {
  assert.deepEqual(wizardTitledButtonsOf([]), []);
});

test('wizardTitlesReading of the titled list of the wizard frame is ok', () => {
  const list = wizardTitledButtonsOf([
    { id: 'a', text: 'Install or update jawata', titled: UNTITLED_INSTALL },
    { id: 'b', text: 'jawata is not installed or not running', titled: TITLED_BOTH },
  ]);
  assert.equal(wizardTitlesReading({ buttons: list }), 'READ ux-wizard-titles: ok');
});

test('scripts/ux-check.mjs ux-wizard-titles reads its buttons with wizardTitledButtonsOf and prints the DIAG line, with no frameWithButton', () => {
  const text = readFileSync(new URL('./ux-check.mjs', import.meta.url), 'utf8');
  const titles = pointText(text, "'ux-wizard-titles'", "'ux-sprint'");
  assert.ok(titles.includes('wizardTitledButtonsOf('), 'the ux-wizard-titles point does not call wizardTitledButtonsOf');
  assert.ok(titles.includes('DIAG ux-wizard-titles: '), 'the ux-wizard-titles point does not print its DIAG line');
  assert.equal(titles.includes('frameWithButton('), false, 'the ux-wizard-titles point still calls frameWithButton');
});
