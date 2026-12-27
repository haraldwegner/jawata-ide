// Tests the pure readers of the update-offer window check on sample values; no window, no process is started.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkUpdate } from '../update/update-check.mjs';
import {
  traceLines,
  dialogReading,
  chosenReading,
  laterReading,
  versionFileFor,
  updateEnvironment,
} from './update-reads.mjs';

const URL_CHOSEN = 'http://127.0.0.1:4321/stand-in-download';
const DIALOG = 'dialog Update|Later';

test('dialogReading is ok for the dialog line', () => {
  assert.equal(dialogReading({ traceText: `${DIALOG}\n` }), 'READ update-offer-dialog: ok');
});

test('dialogReading fails and names the line for a different button text', () => {
  assert.equal(
    dialogReading({ traceText: 'dialog Update|Never\n' }),
    'READ update-offer-dialog: FAIL dialog Update|Never',
  );
});

test('dialogReading fails when the first line is an open line', () => {
  const text = `open ${URL_CHOSEN}\n${DIALOG}\n`;
  assert.equal(dialogReading({ traceText: text }), `READ update-offer-dialog: FAIL open ${URL_CHOSEN}`);
});

test('dialogReading fails with no trace line for an empty text', () => {
  assert.equal(dialogReading({ traceText: '' }), 'READ update-offer-dialog: FAIL no trace line');
});

test('chosenReading is ok for the dialog line and one open line of the expected url', () => {
  const text = `${DIALOG}\nopen ${URL_CHOSEN}\n`;
  assert.equal(chosenReading({ traceText: text, expectedUrl: URL_CHOSEN }), 'READ update-offer-chosen: ok');
});

test('chosenReading fails and names the lines read when the open line is missing', () => {
  assert.equal(
    chosenReading({ traceText: `${DIALOG}\n`, expectedUrl: URL_CHOSEN }),
    `READ update-offer-chosen: FAIL ${DIALOG}`,
  );
});

test('chosenReading fails when the open line names another url', () => {
  const text = `${DIALOG}\nopen http://127.0.0.1:4321/other\n`;
  assert.equal(
    chosenReading({ traceText: text, expectedUrl: URL_CHOSEN }),
    `READ update-offer-chosen: FAIL ${DIALOG} / open http://127.0.0.1:4321/other`,
  );
});

test('chosenReading fails when the open line is there twice', () => {
  const text = `${DIALOG}\nopen ${URL_CHOSEN}\nopen ${URL_CHOSEN}\n`;
  assert.equal(
    chosenReading({ traceText: text, expectedUrl: URL_CHOSEN }),
    `READ update-offer-chosen: FAIL ${DIALOG} / open ${URL_CHOSEN} / open ${URL_CHOSEN}`,
  );
});

test('chosenReading fails when the open line comes before the dialog line', () => {
  const text = `open ${URL_CHOSEN}\n${DIALOG}\n`;
  assert.equal(
    chosenReading({ traceText: text, expectedUrl: URL_CHOSEN }),
    `READ update-offer-chosen: FAIL open ${URL_CHOSEN} / ${DIALOG}`,
  );
});

test('laterReading is ok for the dialog line alone', () => {
  assert.equal(laterReading({ traceText: `${DIALOG}\n` }), 'READ update-offer-later: ok');
});

test('laterReading fails when an open line follows the dialog line', () => {
  const text = `${DIALOG}\nopen ${URL_CHOSEN}\n`;
  assert.equal(
    laterReading({ traceText: text }),
    `READ update-offer-later: FAIL ${DIALOG} / open ${URL_CHOSEN}`,
  );
});

test('laterReading fails for an empty text', () => {
  assert.equal(laterReading({ traceText: '' }), 'READ update-offer-later: FAIL ');
});

test('traceLines ignores blank lines and the spaces around each line', () => {
  assert.deepEqual(traceLines(`  ${DIALOG}  \n\n   \nopen ${URL_CHOSEN}\n`), [DIALOG, `open ${URL_CHOSEN}`]);
});

test('versionFileFor round-trips through the product reader: offered to 0.0.0, not offered to 99.0.0', async () => {
  const text = versionFileFor({ platformKey: 'linux-x64', url: URL_CHOSEN, version: '99.0.0' });
  const read = async () => text;
  const offered = await checkUpdate({ installedVersion: '0.0.0', platform: 'linux-x64', versionFile: 'stand-in', read });
  assert.equal(offered.available, true);
  assert.equal(offered.url, URL_CHOSEN);
  assert.equal(offered.version, '99.0.0');
  const notOffered = await checkUpdate({ installedVersion: '99.0.0', platform: 'linux-x64', versionFile: 'stand-in', read });
  assert.equal(notOffered.available, false);
});

test('updateEnvironment holds exactly the three names with the given values as text', () => {
  const env = updateEnvironment({ address: 'http://127.0.0.1:4321/version.json', trace: '/tmp/t.txt', answer: 0 });
  assert.deepEqual(env, {
    JAWATA_UPDATE_ADDRESS: 'http://127.0.0.1:4321/version.json',
    JAWATA_UPDATE_TRACE: '/tmp/t.txt',
    JAWATA_UPDATE_ANSWER: '0',
  });
});

test('the window driver calls the readers and the app helpers, and holds none of the three variable names nor jawata.org', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = readFileSync(join(here, 'update-check.mjs'), 'utf8');
  for (const name of ['dialogReading', 'chosenReading', 'laterReading', 'stopApp', 'assertNoRealAgent', 'makeStandInPath']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
  for (const name of ['JAWATA_UPDATE_ADDRESS', 'JAWATA_UPDATE_TRACE', 'JAWATA_UPDATE_ANSWER']) {
    assert.ok(!text.includes(name), `the driver holds ${name} itself`);
  }
  assert.ok(!text.includes('jawata.org'), 'the driver holds jawata.org');
});
