import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXPECTED_THEME_ID, NOTICES_COMMAND_LABEL, NOTICES_NEEDLES,
  themeFailures, pickerFailures, themePlugins, extensionsFailures, noticesFailures, screenshotPath, themeVerdict,
} from './theme-reads.mjs';

const here = dirname(fileURLToPath(import.meta.url));

test('themeFailures: no reason when the body holds vs-dark and the theme id, one reason per missing class otherwise', () => {
  assert.deepEqual(themeFailures(['vs-dark', 'jawata-ultra', 'x'], EXPECTED_THEME_ID), []);
  assert.deepEqual(themeFailures(['vs-dark'], EXPECTED_THEME_ID), [`body class ${EXPECTED_THEME_ID} is missing`]);
  assert.deepEqual(themeFailures([], EXPECTED_THEME_ID), ['body class vs-dark is missing', `body class ${EXPECTED_THEME_ID} is missing`]);
});

test('pickerFailures: no reason when the jawata-ultra row is focused, the not-current reason when it is not, the no-row reason when no row shows it, and a focused other theme does not pass', () => {
  assert.deepEqual(pickerFailures([{ text: 'jawata-ultra', classes: ['focused'] }], EXPECTED_THEME_ID), []);
  assert.deepEqual(
    pickerFailures([{ text: 'jawata-ultra', classes: [] }], EXPECTED_THEME_ID),
    [`picker row ${EXPECTED_THEME_ID} is not the current (focused) row`],
  );
  assert.deepEqual(
    pickerFailures([{ text: 'Dark Modern', classes: ['focused'] }], EXPECTED_THEME_ID),
    [`no picker row shows ${EXPECTED_THEME_ID}`],
  );
  assert.deepEqual(
    pickerFailures([{ text: 'Dark Modern', classes: ['focused'] }, { text: 'jawata-ultra', classes: [] }], EXPECTED_THEME_ID),
    [`picker row ${EXPECTED_THEME_ID} is not the current (focused) row`],
  );
});

test('themePlugins: names exactly the keys with a non-empty contributes.themes, ignoring no contributes and an empty themes array', () => {
  const manifests = {
    'jawata-ide-theme': { contributes: { themes: [{ label: 'jawata-ultra' }] } },
    'jawata-chat': { name: 'jawata-chat' },
    'jawata-java': { contributes: { themes: [] } },
  };
  assert.deepEqual(themePlugins(manifests), ['jawata-ide-theme']);
});

test('extensionsFailures: no reason for the two expected ids with a batch of 2 and no theme manifest; the theme reason for a themed id; the extra-plugin reason for a third id', () => {
  const pluginsRoot = '/r/plugins';
  const expectedIds = ['jawata-chat', 'jawata-java'];
  const deployed = { ids: ['jawata-chat', 'jawata-java'], paths: [], batches: [2] };
  const manifests = { 'jawata-chat': { name: 'jawata-chat' }, 'jawata-java': { name: 'jawata-java' } };
  assert.deepEqual(extensionsFailures(deployed, expectedIds, pluginsRoot, manifests), []);

  const themed = { 'jawata-java': { contributes: { themes: [{ label: 'x' }] } } };
  assert.deepEqual(
    extensionsFailures(deployed, expectedIds, pluginsRoot, themed),
    ['plugin jawata-java contributes a theme'],
  );

  const extra = { ids: ['jawata-chat', 'jawata-java', 'third-plugin'], paths: [], batches: [2] };
  assert.ok(
    extensionsFailures(extra, expectedIds, pluginsRoot, manifests).includes('extra plugin third-plugin was deployed'),
  );
});

test('noticesFailures: no reason for a palette row equal to the label and all three needles; the label reason when no row shows it; one needle reason per missing needle', () => {
  const full = NOTICES_NEEDLES.join('\n');
  assert.deepEqual(noticesFailures([NOTICES_COMMAND_LABEL], full), []);
  assert.deepEqual(
    noticesFailures(['Something else'], full),
    [`palette does not list ${NOTICES_COMMAND_LABEL}`],
  );
  assert.deepEqual(
    noticesFailures([NOTICES_COMMAND_LABEL], ''),
    NOTICES_NEEDLES.map((needle) => `opened text lacks ${needle}`),
  );
});

test('the three NOTICES_NEEDLES each occur in notices/jawata-ide/NOTICE.md of the repository', () => {
  const notice = readFileSync(join(here, '..', 'notices', 'jawata-ide', 'NOTICE.md'), 'utf8');
  assert.equal(NOTICES_NEEDLES.length, 3);
  for (const needle of NOTICES_NEEDLES) {
    assert.ok(notice.includes(needle), `NOTICE.md lacks: ${needle}`);
  }
});

test('screenshotPath puts the check picture beside the profile folder', () => {
  assert.equal(screenshotPath('/tmp/p1/profile-x'), '/tmp/p1/28l-ide-theme-check.png');
});

test('themeVerdict: four ok lines for a good reading; a FAIL picker line second when only the picker is bad', () => {
  const good = {
    theme: { classes: ['vs-dark', EXPECTED_THEME_ID] },
    picker: { rows: [{ text: EXPECTED_THEME_ID, classes: ['focused'] }] },
    extensions: {
      deployed: { ids: ['jawata-chat', 'jawata-java'], paths: [], batches: [2] },
      expectedIds: ['jawata-chat', 'jawata-java'],
      pluginsRoot: '/r/plugins',
      manifests: { 'jawata-chat': { name: 'jawata-chat' }, 'jawata-java': { name: 'jawata-java' } },
    },
    notices: { rows: [NOTICES_COMMAND_LABEL], text: NOTICES_NEEDLES.join('\n') },
  };
  const ok = themeVerdict(good);
  assert.deepEqual(ok.lines, [
    'READ theme: ok',
    'READ picker: ok',
    'READ extensions: ok',
    'READ notices: ok',
  ]);
  assert.equal(ok.failed, false);

  const badPicker = { ...good, picker: { rows: [{ text: 'Dark Modern', classes: ['focused'] }] } };
  const bad = themeVerdict(badPicker);
  assert.equal(bad.lines[0], 'READ theme: ok');
  assert.equal(bad.lines[1], `READ picker: FAIL no picker row shows ${EXPECTED_THEME_ID}`);
  assert.equal(bad.lines[2], 'READ extensions: ok');
  assert.equal(bad.lines[3], 'READ notices: ok');
  assert.equal(bad.failed, true);
});
