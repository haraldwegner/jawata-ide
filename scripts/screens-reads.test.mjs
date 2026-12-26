// Tests the pure readers of the Screens window check on sample values; no window, no process is started.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREEN_TABS, SCREENS, screenReading, screenTabsReading, screenEmptyReading, screenErrorReading, SCREENS_VIEW_QUERY, SCREENS_VIEW_HEADER, noPageReading, screensInReadingOrder, placeholdersFromBundle, activeTabReading, activeTabDiag, startupFrameSelector } from './screens-reads.mjs';

const SENTENCE = 'No action run yet \u2014 what the last action did appears here.';
const REAL_BUNDLE = join(dirname(dirname(fileURLToPath(import.meta.url))), 'plugins', 'jawata-chat', 'extension', 'dist', 'screens-webview.js');

const TABS = ['Dashboard', 'Memory', 'Reporting', 'Seats', 'Workflow', 'Comments', 'Settings', 'Help'];
const ORDER = [
  'app', 'projectform', 'projectlist', 'workspacelist', 'runtimesettings', 'memoryview', 'fieldview', 'seatsview',
  'workflowview', 'enginebar', 'editorupdateprompt', 'contextmenu', 'aboutmodal', 'confirmdialog', 'helpview', 'startupproblem',
];

test('SCREENS holds exactly the 16 studio screens in order', () => {
  assert.deepEqual(SCREENS.map((screen) => screen.name), ORDER);
});

test('a found screen with a clean text reads ok, for each of the 16', () => {
  for (const name of ORDER) {
    assert.equal(screenReading(name, { found: true, text: 'a clean frame with 3 rows' }), `READ screen-${name}: ok`);
  }
});

test('a screen whose marker is not found never reads ok, and names its file name, for each of the 16', () => {
  for (const screen of SCREENS) {
    const line = screenReading(screen.name, { found: false, text: '' });
    assert.ok(line.startsWith(`READ screen-${screen.name}: FAIL `), line);
    assert.notEqual(line, `READ screen-${screen.name}: ok`);
    assert.ok(line.includes(screen.file.replace(/\.svelte$/, '')), line);
  }
});

test('ProjectForm not found names ProjectForm', () => {
  assert.match(screenReading('projectform', { found: false, text: 'Dashboard' }), /^READ screen-projectform: FAIL .*ProjectForm/);
});

test('the screens with no way in or no write-free way read their exact lines when not found', () => {
  assert.equal(
    screenReading('startupproblem', { found: false, text: '' }),
    'READ screen-startupproblem: FAIL no way in from the page: StartupProblem',
  );
  assert.equal(
    screenReading('editorupdateprompt', { found: false, text: '' }),
    'READ screen-editorupdateprompt: FAIL not reachable without a write: EditorUpdatePrompt',
  );
  assert.equal(
    screenReading('enginebar', { found: false, text: '' }),
    'READ screen-enginebar: FAIL not reachable without a write: EngineBar',
  );
  assert.match(
    screenReading('confirmdialog', { found: false, text: '' }),
    /^READ screen-confirmdialog: FAIL not reachable without a write: ConfirmDialog/,
  );
});

test('a found screen whose text holds an empty-state phrase fails naming that phrase', () => {
  assert.match(
    screenReading('memoryview', { found: true, text: 'header No copies yet. footer' }),
    /^READ screen-memoryview: FAIL .*No copies yet\./,
  );
});

test('a found screen whose text holds the error marker fails naming it', () => {
  assert.match(
    screenReading('seatsview', { found: true, text: 'banner jawata has no screen named "Seats"' }),
    /^READ screen-seatsview: FAIL .*jawata has no screen named/,
  );
});

test('runtimesettings with the Loading settings text fails', () => {
  assert.match(
    screenReading('runtimesettings', { found: true, text: 'Settings Loading settings...' }),
    /^READ screen-runtimesettings: FAIL .*Loading settings\.\.\./,
  );
});

test('screen-tabs: the eight labels, Comments included, read ok', () => {
  assert.equal(SCREEN_TABS.required.length, 8);
  assert.equal(screenTabsReading({ labels: TABS }), 'READ screen-tabs: ok');
});

test('screen-tabs: seven labels with no Comments fail naming Comments', () => {
  const without = TABS.filter((label) => label !== 'Comments');
  assert.match(screenTabsReading({ labels: without }), /^READ screen-tabs: FAIL .*Comments/);
});

test('screen-tabs: a missing Reporting fails naming Reporting', () => {
  const without = TABS.filter((label) => label !== 'Reporting');
  assert.match(screenTabsReading({ labels: without }), /^READ screen-tabs: FAIL .*Reporting/);
});

test('screen-empty: each of the five empty-state phrases fails, a text with content passes', () => {
  const phrases = [
    'No copies yet.',
    'No rules yet.',
    'No entries in this store yet',
    'No action run yet',
    'No extra memory roots yet.',
  ];
  for (const phrase of phrases) {
    assert.match(screenEmptyReading('Memory', `header ${phrase} footer`), /^READ screen-empty: FAIL /);
  }
  assert.equal(screenEmptyReading('Memory', 'header 12 copies listed'), 'READ screen-empty: ok');
});

test('screen-error: the banner text marker fails, a clean text passes', () => {
  assert.match(
    screenErrorReading('Seats', 'banner error jawata has no screen named "Seats"'),
    /^READ screen-error: FAIL /,
  );
  assert.equal(screenErrorReading('Seats', 'Seats list 3 rows'), 'READ screen-error: ok');
});

test('the palette query and the part header name the Screens view', () => {
  assert.equal(SCREENS_VIEW_QUERY, 'Focus on Jawata Screens View');
  assert.equal(SCREENS_VIEW_HEADER, 'Jawata Screens');
});

test('no page reading names the point and lists the frame addresses it saw', () => {
  assert.equal(
    noPageReading('tabs', ['http://a', 'http://b']),
    'READ screen-tabs: FAIL the Screens page frame was not found, no frame holds nav.nav-tabs; frames: http://a http://b',
  );
  assert.ok(noPageReading('app', []).endsWith('frames: (none)'));
  assert.equal(noPageReading('app', []).includes(': ok'), false);
});

test('a not-found Memory view with areaText names MemoryView, the React copy, the tab and the excerpt', () => {
  const line = screenReading('memoryview', { found: false, text: 'Jawata Screens', areaText: 'Loading...' });
  assert.match(line, /^READ screen-memoryview: FAIL MemoryView \(React copy\): .*not found on the Memory tab; the tab shows "Loading\.\.\."$/);
});

test('a not-found Memory view without areaText keeps the line the existing test expects', () => {
  assert.equal(
    screenReading('memoryview', { found: false, text: 'Jawata Screens' }),
    'READ screen-memoryview: FAIL MemoryView: button reading "Back up now" not found on the Memory tab; read "Jawata Screens"',
  );
});

test('a found marker with areaText holding Loading seats fails naming Loading seats', () => {
  assert.match(
    screenReading('seatsview', { found: true, text: 'Seats list', areaText: 'Loading seats' }),
    /^READ screen-seatsview: FAIL .*Loading seats/,
  );
});

test('a found marker with a clean areaText reads ok', () => {
  assert.equal(
    screenReading('memoryview', { found: true, text: 'a clean frame with 3 rows', areaText: '12 copies listed' }),
    'READ screen-memoryview: ok',
  );
});

test('screensInReadingOrder keeps the 16 entries, puts editorupdateprompt last, and the others in their order', () => {
  const ordered = screensInReadingOrder(SCREENS);
  assert.equal(ordered.length, SCREENS.length);
  assert.equal(ordered[ordered.length - 1].name, 'editorupdateprompt');
  assert.deepEqual(
    ordered.filter((screen) => screen.name !== 'editorupdateprompt').map((screen) => screen.name),
    ORDER.filter((name) => name !== 'editorupdateprompt'),
  );
});

test('activeTabReading gives the ok line when the active tab is the tab named', () => {
  assert.equal(activeTabReading('Dashboard', 'Dashboard'), 'READ screen-active-Dashboard: ok');
});

test('activeTabReading gives the exact FAIL line when the active tab is another', () => {
  assert.equal(activeTabReading('Dashboard', 'Workflow'), 'READ screen-active-Dashboard: FAIL the active tab is "Workflow", not Dashboard');
});

test('activeTabDiag names the tab and the active tab it reads before the first click', () => {
  const line = activeTabDiag('Dashboard', 'Workflow');
  assert.ok(line.startsWith('DIAG active-tab-before-click'), line);
  assert.ok(line.includes('Dashboard') && line.includes('Workflow'), line);
});

test('screens-check.mjs reads the active tab through activeTabReading and keeps no inline FAIL text for it', () => {
  const text = readFileSync(new URL('./screens-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('activeTabReading'), 'the driver names activeTabReading');
  assert.equal(text.includes('the active tab is'), false, 'the driver must not carry the inline FAIL text');
});

test('startupFrameSelector gives the marker selector of the startupproblem screen', () => {
  assert.equal(startupFrameSelector(SCREENS), '[role=alert] h1');
});

test('startupFrameSelector does not give the Screens tab bar selector', () => {
  assert.notEqual(startupFrameSelector(SCREENS), 'nav.nav-tabs');
});

test('startupFrameSelector of a list with no startupproblem entry throws naming startupproblem', () => {
  assert.throws(() => startupFrameSelector([]), (error) => error instanceof Error && error.message.includes('startupproblem'));
});

test('screens-check.mjs finds the startup problem frame through startupFrameSelector and not the tab-bar lookup of the second app', () => {
  const text = readFileSync(new URL('./screens-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('startupFrameSelector('), 'the driver names startupFrameSelector');
  assert.equal(text.includes('waitForScreensFrame(page2'), false, 'the second app must not wait for the tab bar');
});

test('screens-check.mjs reads in reading order, writes the prompt marker after its screens loop starts, and never clicks an answer', () => {
  const text = readFileSync(new URL('./screens-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('screensInReadingOrder'), 'the driver names screensInReadingOrder');
  assert.ok(text.includes('EDITOR_PROMPT_MARKER'), 'the driver names EDITOR_PROMPT_MARKER');
  const write = text.indexOf('writeFileSync(join(handoffDir, EDITOR_PROMPT_MARKER)');
  const read = text.indexOf('readScreen(screen, page, frame, labels)');
  assert.ok(write !== -1 && read !== -1 && write > read, `marker write at ${write}, readScreen at ${read}`);
  for (const forbidden of ['.btn-update', '.btn-decline', 'answerEditorUpdate']) {
    assert.equal(text.includes(forbidden), false, `the driver must not name ${forbidden}`);
  }
});

test('placeholdersFromBundle returns the full decoded sentence of one literal with an escaped dash', () => {
  const bundle = 'x"No action run yet \\u2014 what the last action did appears here."y';
  assert.deepEqual(placeholdersFromBundle(bundle), [SENTENCE]);
});

test('placeholdersFromBundle returns [] without the literal, and lists two equal literals once', () => {
  assert.deepEqual(placeholdersFromBundle('nothing of the kind here'), []);
  const twice = `"${SENTENCE}" and "${SENTENCE}"`;
  assert.deepEqual(placeholdersFromBundle(twice), [SENTENCE]);
});

test('screenEmptyReading: the placeholder sentence with a Dashboard word is not an empty state', () => {
  assert.equal(screenEmptyReading('Memory', `${SENTENCE} Dashboard`, [SENTENCE]), 'READ screen-empty: ok');
});

test('screenEmptyReading: a planted real empty state still fails and names No copies yet., with the placeholder given', () => {
  assert.match(screenEmptyReading('Memory', 'Back up now No copies yet.', [SENTENCE]), /^READ screen-empty: FAIL .*No copies yet\./);
});

test('screenEmptyReading: the bare words No action run yet outside the full sentence still fail', () => {
  assert.match(screenEmptyReading('Memory', 'No action run yet', [SENTENCE]), /^READ screen-empty: FAIL /);
});

test('screenEmptyReading: without placeholders the sentence still fails, as before', () => {
  assert.match(screenEmptyReading('Memory', SENTENCE), /^READ screen-empty: FAIL /);
});

test('screenReading memoryview: the placeholder sentence with its placeholder reads ok, without it fails', () => {
  assert.equal(screenReading('memoryview', { found: true, text: SENTENCE, placeholders: [SENTENCE] }), 'READ screen-memoryview: ok');
  assert.match(screenReading('memoryview', { found: true, text: SENTENCE }), /^READ screen-memoryview: FAIL .*No action run yet/);
});

test('placeholdersFromBundle of the real built bundle holds at least one text, each starting with No action run yet', {
  skip: existsSync(REAL_BUNDLE) ? false : `no built bundle at ${REAL_BUNDLE}`,
}, () => {
  const texts = placeholdersFromBundle(readFileSync(REAL_BUNDLE, 'utf8'));
  assert.ok(texts.length >= 1, 'at least one placeholder text');
  for (const text of texts) assert.ok(text.startsWith('No action run yet'), text);
});

test('screens-check.mjs reads the built bundle, names placeholdersFromBundle and prints the DIAG memory-placeholder line', () => {
  const text = readFileSync(new URL('./screens-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('screens-webview.js'), 'the driver names the bundle');
  assert.ok(text.includes('placeholdersFromBundle'), 'the driver names placeholdersFromBundle');
  assert.ok(text.includes('DIAG memory-placeholder'), 'the driver prints the DIAG memory-placeholder line');
});

test('a long areaText is cut to 120 characters in the not-found line', () => {
  const long = 'x'.repeat(300);
  const line = screenReading('memoryview', { found: false, text: '', areaText: long });
  assert.ok(line.includes(`"${'x'.repeat(120)}"`), line);
  assert.equal(line.includes('x'.repeat(121)), false);
});
