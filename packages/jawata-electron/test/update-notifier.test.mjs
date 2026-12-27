import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const productFile = path.join(here, '..', 'src', 'electron-main', 'update-notifier.js');
const URL_OFFER = 'https://jawata.org/dl/ide-linux-x64.tar.gz';
const URL_TRACE = 'https://jawata.org/dl/ide-linux-x64.tar.gz';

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

let loads = 0;

/**
 * Imports the product module from its own file. Each call uses a new query string, so the module
 * is evaluated again and its module-level reads of the environment variables happen at this load.
 */
async function loadModule() {
  loads += 1;
  return import(`${pathToFileURL(productFile).href}?copy=${loads}`);
}

function callsNamed(calls, name) {
  return calls.filter(c => c[0] === name);
}

test('the offer is shown once, with an Update and a Later button, the version named, and the default and cancel buttons', async () => {
  const { stand, calls } = stubElectron(async () => ({ response: 1 }));
  const { showUpdateOffer } = await loadModule();
  await showUpdateOffer({ version: '4.7.1', url: URL_OFFER }, stand);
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
  const { showUpdateOffer } = await loadModule();
  await showUpdateOffer({ version: '4.7.1', url: URL_OFFER }, stand);
  const opened = callsNamed(calls, 'openExternal');
  assert.equal(opened.length, 1);
  assert.equal(opened[0][1], URL_OFFER);
});

test('when Later is chosen, nothing is opened', async () => {
  const { stand, calls } = stubElectron(async () => ({ response: 1 }));
  const { showUpdateOffer } = await loadModule();
  await showUpdateOffer({ version: '4.7.1', url: URL_OFFER }, stand);
  assert.equal(callsNamed(calls, 'openExternal').length, 0);
});

test('while the dialog is still open, nothing has been opened and no stand-in except the dialog has been called', async () => {
  let release;
  const { stand, calls } = stubElectron(() => new Promise((resolve) => { release = resolve; }));
  const { showUpdateOffer } = await loadModule();
  const pending = showUpdateOffer({ version: '4.7.1', url: URL_OFFER }, stand);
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

test('the product module no longer imports electron, and the test file no longer rewrites an import line', () => {
  const product = fs.readFileSync(productFile, 'utf8');
  assert.ok(!product.includes("from 'electron'"), 'update-notifier.js still imports electron');
  const own = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
  assert.ok(!own.includes('ELECTRON' + '_IMPORT'), 'the test file still holds the electron import constant');
  assert.ok(!own.includes('.replace' + '('), 'the test file still rewrites a line of the product file');
});

test('installedVersion answers the version that the app stand-in gives', async () => {
  const { installedVersion } = await loadModule();
  assert.equal(installedVersion({ app: { getVersion: () => '9.9.9' } }), '9.9.9');
});

const VARIABLES = ['JAWATA_UPDATE_ADDRESS', 'JAWATA_UPDATE_TRACE', 'JAWATA_UPDATE_ANSWER'];

/** Sets the three variables (undefined deletes one), runs the body, and puts the three back as they were. */
async function withVariables(values, body) {
  const saved = {};
  for (const name of VARIABLES) saved[name] = process.env[name];
  try {
    for (const name of VARIABLES) {
      if (values[name] === undefined) delete process.env[name];
      else process.env[name] = values[name];
    }
    return await body();
  } finally {
    for (const name of VARIABLES) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  }
}

/** Replaces globalThis.fetch by a recorder that answers the given response; restore() puts the original back. */
function recordFetch(response) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (address) => { calls.push(address); return response; };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function okAnswer(text) {
  return { ok: true, status: 200, text: async () => text };
}

test('a loopback address 127.0.0.1 is fetched once and its text returned', async () => {
  const fetched = recordFetch(okAnswer('{"version":"4.7.1"}'));
  try {
    const { readVersionFile } = await loadModule();
    const text = await readVersionFile('http://127.0.0.1:4321/version.json');
    assert.equal(fetched.calls.length, 1);
    assert.equal(fetched.calls[0], 'http://127.0.0.1:4321/version.json');
    assert.equal(text, '{"version":"4.7.1"}');
  } finally {
    fetched.restore();
  }
});

test('a loopback address localhost is fetched once and its text returned', async () => {
  const fetched = recordFetch(okAnswer('{"version":"4.7.1"}'));
  try {
    const { readVersionFile } = await loadModule();
    const text = await readVersionFile('http://localhost:4321/version.json');
    assert.equal(fetched.calls.length, 1);
    assert.equal(text, '{"version":"4.7.1"}');
  } finally {
    fetched.restore();
  }
});

test('the https address jawata.org is still fetched once and its text returned', async () => {
  const fetched = recordFetch(okAnswer('{"version":"4.7.1"}'));
  try {
    const { readVersionFile } = await loadModule();
    const text = await readVersionFile('https://jawata.org/version.json');
    assert.equal(fetched.calls.length, 1);
    assert.equal(text, '{"version":"4.7.1"}');
  } finally {
    fetched.restore();
  }
});

test('an http address that is not loopback is not fetched and the read fails', async () => {
  const fetched = recordFetch(okAnswer('x'));
  try {
    const { readVersionFile } = await loadModule();
    await assert.rejects(readVersionFile('http://example.com/version.json'));
    assert.equal(fetched.calls.length, 0);
  } finally {
    fetched.restore();
  }
});

test('a non-ok answer of the loopback address throws a message that holds HTTP 404', async () => {
  const fetched = recordFetch({ ok: false, status: 404, text: async () => '' });
  try {
    const { readVersionFile } = await loadModule();
    await assert.rejects(readVersionFile('http://127.0.0.1:4321/version.json'), (error) => {
      assert.ok(error.message.includes('HTTP 404'), error.message);
      return true;
    });
  } finally {
    fetched.restore();
  }
});

test('with the trace set and no answer, the trace holds the dialog line and the dialog is shown once', async () => {
  const folder = fs.mkdtempSync('/tmp/update-trace-');
  const trace = path.join(folder, 'trace.txt');
  try {
    await withVariables({ JAWATA_UPDATE_TRACE: trace }, async () => {
      const { stand, calls } = stubElectron(async () => ({ response: 1 }));
      const { showUpdateOffer } = await loadModule();
      await showUpdateOffer({ version: '4.7.1', url: URL_TRACE }, stand);
      assert.equal(callsNamed(calls, 'showMessageBox').length, 1);
      assert.equal(fs.readFileSync(trace, 'utf8'), 'dialog Update|Later\n');
    });
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('with the trace and the answer 0, the dialog is not shown, the trace holds dialog then open, and the url is opened once', async () => {
  const folder = fs.mkdtempSync('/tmp/update-trace-');
  const trace = path.join(folder, 'trace.txt');
  try {
    await withVariables({ JAWATA_UPDATE_TRACE: trace, JAWATA_UPDATE_ANSWER: '0' }, async () => {
      const { stand, calls } = stubElectron(async () => ({ response: 1 }));
      const { showUpdateOffer } = await loadModule();
      await showUpdateOffer({ version: '4.7.1', url: URL_TRACE }, stand);
      assert.equal(callsNamed(calls, 'showMessageBox').length, 0);
      assert.equal(fs.readFileSync(trace, 'utf8'), `dialog Update|Later\nopen ${URL_TRACE}\n`);
      const opened = callsNamed(calls, 'openExternal');
      assert.equal(opened.length, 1);
      assert.equal(opened[0][1], URL_TRACE);
    });
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('with the trace and the answer 1, the trace holds only the dialog line and nothing is opened or shown', async () => {
  const folder = fs.mkdtempSync('/tmp/update-trace-');
  const trace = path.join(folder, 'trace.txt');
  try {
    await withVariables({ JAWATA_UPDATE_TRACE: trace, JAWATA_UPDATE_ANSWER: '1' }, async () => {
      const { stand, calls } = stubElectron(async () => ({ response: 0 }));
      const { showUpdateOffer } = await loadModule();
      await showUpdateOffer({ version: '4.7.1', url: URL_TRACE }, stand);
      assert.equal(fs.readFileSync(trace, 'utf8'), 'dialog Update|Later\n');
      assert.equal(callsNamed(calls, 'openExternal').length, 0);
      assert.equal(callsNamed(calls, 'showMessageBox').length, 0);
    });
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('with the answer 0 and no trace, the url is opened once and no file is written', async () => {
  const folder = fs.mkdtempSync('/tmp/update-trace-');
  try {
    await withVariables({ JAWATA_UPDATE_ANSWER: '0' }, async () => {
      const { stand, calls } = stubElectron(async () => ({ response: 1 }));
      const { showUpdateOffer } = await loadModule();
      await showUpdateOffer({ version: '4.7.1', url: URL_TRACE }, stand);
      assert.equal(callsNamed(calls, 'openExternal').length, 1);
      assert.equal(callsNamed(calls, 'showMessageBox').length, 0);
      assert.deepEqual(fs.readdirSync(folder), []);
    });
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('with the answer 2, which is not a preset answer, the native dialog is shown and its answer is used', async () => {
  await withVariables({ JAWATA_UPDATE_ANSWER: '2' }, async () => {
    const { stand, calls } = stubElectron(async () => ({ response: 0 }));
    const { showUpdateOffer } = await loadModule();
    await showUpdateOffer({ version: '4.7.1', url: URL_TRACE }, stand);
    assert.equal(callsNamed(calls, 'showMessageBox').length, 1);
    assert.equal(callsNamed(calls, 'openExternal').length, 1);
  });
});

test('with no variable set, the native dialog is shown once and nothing is written', async () => {
  await withVariables({}, async () => {
    const { stand, calls } = stubElectron(async () => ({ response: 1 }));
    const { showUpdateOffer } = await loadModule();
    await showUpdateOffer({ version: '4.7.1', url: URL_TRACE }, stand);
    assert.equal(callsNamed(calls, 'showMessageBox').length, 1);
    assert.equal(callsNamed(calls, 'openExternal').length, 0);
  });
});

test('a variable set after the load has no effect', async () => {
  await withVariables({}, async () => {
    const { stand, calls } = stubElectron(async () => ({ response: 1 }));
    const { showUpdateOffer } = await loadModule();
    process.env.JAWATA_UPDATE_ANSWER = '0';
    await showUpdateOffer({ version: '4.7.1', url: URL_TRACE }, stand);
    assert.equal(callsNamed(calls, 'openExternal').length, 0);
    assert.equal(callsNamed(calls, 'showMessageBox').length, 1);
  });
});
