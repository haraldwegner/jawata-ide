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
  removedNamesReading,
  formatReading,
  themeReading,
  markdownReading,
  wizardTextReading,
  sprintReading,
  headingReading,
  tabColourReading,
  uxLaunchEnvironment,
} from './ux-reads.mjs';
import { makeStandInPath } from './agent-path.mjs';

test('READ_NAMES lists the twelve readings in order', () => {
  assert.deepEqual(READ_NAMES, ['ux-1', 'ux-2', 'ux-5', 'ux-9', 'ux-removed', 'ux-format', 'ux-theme', 'ux-markdown', 'ux-wizard', 'ux-sprint', 'ux-heading', 'ux-tabs']);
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

test('ux-9 is ok when the Explorer shows with content and the folded width is the floor and the editor gains the freed width', () => {
  const line = explorerReading({ explorerShown: true, leftWidth: 300, leftHasContent: true, foldedWidth: 432, floor: 432, editorGain: 96, freedWidth: 96 });
  assert.equal(line, 'READ ux-9: ok');
});

test('ux-9 FAILs an empty left panel and names it', () => {
  const line = explorerReading({ explorerShown: true, leftWidth: 300, leftHasContent: false, foldedWidth: 432, floor: 432, editorGain: 96, freedWidth: 96 });
  assert.ok(line.startsWith('READ ux-9: FAIL '), line);
  assert.ok(line.includes('empty'), line);
});

test('ux-9 FAILs a folded width above the floor and names both numbers', () => {
  const line = explorerReading({ explorerShown: true, leftWidth: 300, leftHasContent: true, foldedWidth: 500, floor: 432, editorGain: 96, freedWidth: 96 });
  assert.ok(line.startsWith('READ ux-9: FAIL '), line);
  assert.ok(line.includes('500') && line.includes('432'), line);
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
