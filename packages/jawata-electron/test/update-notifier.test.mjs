import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const productFile = path.join(here, '..', 'src', 'electron-main', 'update-notifier.js');
const ELECTRON_IMPORT = "import { app, dialog, shell } from 'electron';";
const URL_OFFER = 'https://jawata.org/dl/ide-linux-x64.tar.gz';

/** Stand-ins for electron's app, dialog and shell; every call is recorded in order. */
function stubElectron(answer) {
  const calls = [];
  const stand = {
    app: { getVersion: () => { calls.push(['getVersion']); return '0.0.0'; } },
    dialog: {
      showMessageBox: (options) => { calls.push(['showMessageBox', options]); return answer(options); },
    },
    shell: { openExternal: (address) => { calls.push(['openExternal', address]); return Promise.resolve(); } },
  };
  return { stand, calls };
}

let copies = 0;

/**
 * Loads the product module with its electron import replaced by the stand-ins: the one import line is
 * swapped for a read from globalThis.__electronStub, the copy is written into a folder made under /tmp,
 * imported, and the folder is removed again. The product file itself is not edited.
 */
async function loadWithStand(stand) {
  globalThis.__electronStub = stand;
  const source = fs.readFileSync(productFile, 'utf8');
  if (source.split(ELECTRON_IMPORT).length !== 2) {
    throw new Error('the electron import line is not found exactly once in the product file');
  }
  const copy = source.replace(ELECTRON_IMPORT, 'const { app, dialog, shell } = globalThis.__electronStub;');
  const folder = fs.mkdtempSync('/tmp/update-notifier-');
  try {
    const file = path.join(folder, 'update-notifier.mjs');
    fs.writeFileSync(file, copy);
    copies += 1;
    return await import(`${pathToFileURL(file).href}?copy=${copies}`);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    delete globalThis.__electronStub;
  }
}

function callsNamed(calls, name) {
  return calls.filter(c => c[0] === name);
}

test('the offer is shown once, with an Update and a Later button, the version named, and the default and cancel buttons', async () => {
  const { stand, calls } = stubElectron(async () => ({ response: 1 }));
  const { showUpdateOffer } = await loadWithStand(stand);
  await showUpdateOffer({ version: '4.7.1', url: URL_OFFER });
  const shown = callsNamed(calls, 'showMessageBox');
  assert.equal(shown.length, 1);
  const options = shown[0][1];
  assert.deepEqual(options.buttons, ['Update', 'Later']);
  assert.ok(options.message.includes('4.7.1'), `the message does not name the version: ${options.message}`);
  assert.equal(options.defaultId, 0);
  assert.equal(options.cancelId, 1);
});

test('when Update is chosen, the offered url is opened once', async () => {
  const { stand, calls } = stubElectron(async () => ({ response: 0 }));
  const { showUpdateOffer } = await loadWithStand(stand);
  await showUpdateOffer({ version: '4.7.1', url: URL_OFFER });
  const opened = callsNamed(calls, 'openExternal');
  assert.equal(opened.length, 1);
  assert.equal(opened[0][1], URL_OFFER);
});

test('when Later is chosen, nothing is opened', async () => {
  const { stand, calls } = stubElectron(async () => ({ response: 1 }));
  const { showUpdateOffer } = await loadWithStand(stand);
  await showUpdateOffer({ version: '4.7.1', url: URL_OFFER });
  assert.equal(callsNamed(calls, 'openExternal').length, 0);
});

test('while the dialog is still open, nothing has been opened and no stand-in except the dialog has been called', async () => {
  let release;
  const { stand, calls } = stubElectron(() => new Promise((resolve) => { release = resolve; }));
  const { showUpdateOffer } = await loadWithStand(stand);
  const pending = showUpdateOffer({ version: '4.7.1', url: URL_OFFER });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(callsNamed(calls, 'openExternal').length, 0, 'a url was opened while the dialog was open');
  assert.deepEqual(calls.map(c => c[0]), ['showMessageBox'], 'a stand-in other than the dialog was called');
  release({ response: 0 });
  await pending;
  assert.equal(callsNamed(calls, 'openExternal').length, 1);
});

test('the Javadoc above showUpdateOffer says Update and a Later button, and does not say Download', () => {
  const text = fs.readFileSync(productFile, 'utf8');
  const at = text.indexOf('export async function showUpdateOffer');
  assert.ok(at > 0, 'showUpdateOffer is not in the product file');
  const block = text.slice(text.lastIndexOf('/**', at), at);
  assert.ok(block.includes('Update and a Later button'), `the Javadoc does not name Update and a Later button: ${block}`);
  assert.ok(!block.includes('Download'), 'the Javadoc still says Download');
});
