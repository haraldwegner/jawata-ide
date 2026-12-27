import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { offerUpdate } from '../src/electron-main/update-offer.js';
import { UPDATE_ADDRESS, updateAddress } from '../src/electron-main/update-address.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const electronMain = path.join(here, '..', 'src', 'electron-main');
const SHA = 'b'.repeat(64);
const URL_LINUX = 'https://jawata.org/dl/ide-linux-x64.tar.gz';

function versionText(ideVersion) {
  return JSON.stringify({
    version: '4.6.44',
    ide: {
      version: ideVersion,
      sourceTag: 'https://jawata.org/source/ide-4.7.0',
      files: { 'linux-x64': { url: URL_LINUX, sha256: SHA } },
    },
  });
}

function stubReader(text) {
  return async () => text;
}

test('an available update calls notify exactly once with the version and the url and returns available true', async () => {
  const calls = [];
  const result = await offerUpdate({
    installedVersion: '4.6.0',
    platform: 'linux-x64',
    versionFile: 'stand-in',
    read: stubReader(versionText('4.7.0')),
    notify: (r) => calls.push(r),
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].version, '4.7.0');
  assert.equal(calls[0].url, URL_LINUX);
  assert.equal(result.available, true);
});

test('an equal version calls notify zero times', async () => {
  const calls = [];
  await offerUpdate({
    installedVersion: '4.7.0',
    platform: 'linux-x64',
    versionFile: 'stand-in',
    read: stubReader(versionText('4.7.0')),
    notify: (r) => calls.push(r),
  });
  assert.equal(calls.length, 0);
});

test('an absent ide key calls notify zero times', async () => {
  const calls = [];
  await offerUpdate({
    installedVersion: '4.6.0',
    platform: 'linux-x64',
    versionFile: 'stand-in',
    read: stubReader(JSON.stringify({ version: '4.6.44' })),
    notify: (r) => calls.push(r),
  });
  assert.equal(calls.length, 0);
});

test('a reader that throws gives no exception, notify zero times and available false', async () => {
  const calls = [];
  const result = await offerUpdate({
    installedVersion: '4.6.0',
    platform: 'linux-x64',
    versionFile: 'stand-in',
    read: async () => {
      throw new Error('no network');
    },
    notify: (r) => calls.push(r),
  });
  assert.equal(calls.length, 0);
  assert.equal(result.available, false);
});

test('a notifier that rejects gives no unhandled rejection, still resolves available true, and is called once', async () => {
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  const calls = [];
  let result;
  try {
    result = await offerUpdate({
      installedVersion: '4.6.0',
      platform: 'linux-x64',
      versionFile: 'stand-in',
      read: stubReader(versionText('4.7.0')),
      notify: (r) => {
        calls.push(r);
        return Promise.reject(new Error('dialog refused'));
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
  assert.equal(unhandled.length, 0);
  assert.equal(result.available, true);
  assert.equal(calls.length, 1);
});

test('UPDATE_ADDRESS equals https://jawata.org/version.json', () => {
  assert.equal(UPDATE_ADDRESS, 'https://jawata.org/version.json');
});

test('updateAddress without the variable answers the real address', () => {
  assert.equal(updateAddress({}), 'https://jawata.org/version.json');
});

test('updateAddress with an empty JAWATA_UPDATE_ADDRESS answers the real address', () => {
  assert.equal(updateAddress({ JAWATA_UPDATE_ADDRESS: '' }), 'https://jawata.org/version.json');
});

test('updateAddress with JAWATA_UPDATE_ADDRESS answers that address', () => {
  assert.equal(
    updateAddress({ JAWATA_UPDATE_ADDRESS: 'http://127.0.0.1:4321/version.json' }),
    'http://127.0.0.1:4321/version.json',
  );
});

test('the main module reads the address once through updateAddress(process.env) and not the variable itself', () => {
  const source = fs.readFileSync(path.join(electronMain, 'jawata-electron-main-module.js'), 'utf8');
  assert.equal(source.split('updateAddress(process.env)').length - 1, 1);
  assert.ok(!source.includes('JAWATA_UPDATE_ADDRESS'));
});

test('the main module no longer imports UPDATE_ADDRESS', () => {
  const source = fs.readFileSync(path.join(electronMain, 'jawata-electron-main-module.js'), 'utf8');
  assert.ok(!source.includes('UPDATE_ADDRESS'));
});

test('update-offer.js and update-notifier.js contain no jawata.org and none of the platform texts', () => {
  for (const name of ['update-offer.js', 'update-notifier.js']) {
    const source = fs.readFileSync(path.join(electronMain, name), 'utf8');
    assert.ok(!source.includes('jawata.org'), `${name} holds jawata.org`);
    for (const text of ['process.platform', 'isOSX', 'isWindows', 'isLinux']) {
      assert.ok(!source.includes(text), `${name} holds ${text}`);
    }
  }
});

test('update-notifier.js contains showMessageBox, openExternal and getVersion', () => {
  const source = fs.readFileSync(path.join(electronMain, 'update-notifier.js'), 'utf8');
  assert.ok(source.includes('showMessageBox'));
  assert.ok(source.includes('openExternal'));
  assert.ok(source.includes('getVersion'));
});

test('the main module contains the contribution wiring and keeps the rebind', () => {
  const source = fs.readFileSync(path.join(electronMain, 'jawata-electron-main-module.js'), 'utf8');
  for (const text of [
    'ElectronMainApplicationContribution',
    'JawataUpdateContribution',
    'onStart',
    'offerUpdate',
    'showUpdateOffer(offer, { dialog, shell })',
    'updateAddress(process.env)',
    'bind(ElectronMainApplicationContribution)',
    'rebind(ElectronMainApplication)',
  ]) {
    assert.ok(source.includes(text), `main module lacks ${text}`);
  }
  assert.ok(!source.includes('await offerUpdate'), 'startup awaits the offer');
});
