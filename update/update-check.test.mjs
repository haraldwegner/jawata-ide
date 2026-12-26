import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkUpdate, platformKeyOf, machinePlatformKey } from './update-check.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SHA = 'a'.repeat(64);
const TAG = 'https://jawata.org/source/ide-4.7.0';
const URL_LINUX = 'https://jawata.org/dl/ide-linux-x64.tar.gz';
let dir;

before(() => {
  dir = fs.mkdtempSync('/tmp/jawata-ide-update-test-');
});

after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function versionFile(name, content) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return file;
}

function ideFile(ideVersion, files) {
  return { version: '4.6.44', minimumJava: 21, ide: { version: ideVersion, sourceTag: TAG, files } };
}

const reader = (p) => fs.readFileSync(p, 'utf8');
const linuxFiles = { 'linux-x64': { url: URL_LINUX, sha256: SHA } };

test('a higher ide version is offered with its url, sha256 and source tag', async () => {
  const file = versionFile('higher.json', ideFile('4.7.0', linuxFiles));
  const r = await checkUpdate({ installedVersion: '4.6.0', platform: 'linux-x64', versionFile: file, read: reader });
  assert.equal(r.available, true);
  assert.equal(r.version, '4.7.0');
  assert.equal(r.url, URL_LINUX);
  assert.equal(r.sha256, SHA);
  assert.equal(r.sourceTag, TAG);
});

test('an equal ide version is not offered (control)', async () => {
  const file = versionFile('equal.json', ideFile('4.7.0', linuxFiles));
  const r = await checkUpdate({ installedVersion: '4.7.0', platform: 'linux-x64', versionFile: file, read: reader });
  assert.equal(r.available, false);
});

test('a lower ide version is not offered (control)', async () => {
  const file = versionFile('lower.json', ideFile('4.6.0', linuxFiles));
  const r = await checkUpdate({ installedVersion: '4.7.0', platform: 'linux-x64', versionFile: file, read: reader });
  assert.equal(r.available, false);
});

test('an absent ide key gives available false and a message that names the ide key', async () => {
  const file = versionFile('no-ide.json', { version: '4.6.44', minimumJava: 21 });
  const r = await checkUpdate({ installedVersion: '4.6.0', platform: 'linux-x64', versionFile: file, read: reader });
  assert.equal(r.available, false);
  assert.match(r.message, /ide/);
});

test('a platform with no file gives available false and a message that names the platform', async () => {
  const file = versionFile('no-platform.json', ideFile('4.7.0', linuxFiles));
  const r = await checkUpdate({ installedVersion: '4.6.0', platform: 'windows-x64', versionFile: file, read: reader });
  assert.equal(r.available, false);
  assert.match(r.message, /windows-x64/);
});

test('a sha256 of 63 characters is refused', async () => {
  const short = { 'linux-x64': { url: URL_LINUX, sha256: 'a'.repeat(63) } };
  const file = versionFile('short-sha.json', ideFile('4.7.0', short));
  const r = await checkUpdate({ installedVersion: '4.6.0', platform: 'linux-x64', versionFile: file, read: reader });
  assert.equal(r.available, false);
});

test('an unreadable file gives available false and a message', async () => {
  const r = await checkUpdate({
    installedVersion: '4.6.0',
    platform: 'linux-x64',
    versionFile: path.join(dir, 'anything.json'),
    read: () => {
      throw new Error('no network');
    },
  });
  assert.equal(r.available, false);
  assert.equal(typeof r.message, 'string');
  assert.ok(r.message.length > 0);
});

test('4.10.0 is higher than 4.9.0: numbers, not text', async () => {
  const file = versionFile('numbers.json', ideFile('4.10.0', linuxFiles));
  const r = await checkUpdate({ installedVersion: '4.9.0', platform: 'linux-x64', versionFile: file, read: reader });
  assert.equal(r.available, true);
});

test('platformKeyOf gives the four keys for the four pairs and null for freebsd x64', () => {
  assert.equal(platformKeyOf({ platform: 'linux', arch: 'x64' }), 'linux-x64');
  assert.equal(platformKeyOf({ platform: 'darwin', arch: 'arm64' }), 'macos-arm64');
  assert.equal(platformKeyOf({ platform: 'darwin', arch: 'x64' }), 'macos-x64');
  assert.equal(platformKeyOf({ platform: 'win32', arch: 'x64' }), 'windows-x64');
  assert.equal(platformKeyOf({ platform: 'freebsd', arch: 'x64' }), null);
});

test('machinePlatformKey returns one of the four keys or null', () => {
  const keys = ['linux-x64', 'macos-arm64', 'macos-x64', 'windows-x64', null];
  assert.ok(keys.includes(machinePlatformKey()));
});

test('update-check.mjs contains neither jawata.org nor https://', () => {
  const source = fs.readFileSync(path.join(here, 'update-check.mjs'), 'utf8');
  assert.ok(!source.includes('jawata.org'));
  assert.ok(!source.includes('https://'));
});
