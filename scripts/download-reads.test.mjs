// Tests of the download page reader: content types, the stand-in version, the verdict of the download list and the launch environment.
// Every test makes its folders under /tmp and removes them; none starts a server, reads process.env.PATH or runs a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { contentTypeOf, standInVersion, downloadVerdict, downloadLaunchEnvironment } from './download-reads.mjs';
import { makeStandInPath } from './agent-path.mjs';

const ORIGIN = 'http://127.0.0.1:5';

function rowsFor(version) {
  return Object.entries(version.ide.files).map(([platform, file]) => ({
    url: file.url,
    sha256: file.sha256,
    licenceHref: 'LICENSE.txt',
    sourceHref: version.ide.sourceTag,
  }));
}

test('contentTypeOf answers the six content types and application/octet-stream for x.bin', () => {
  assert.equal(contentTypeOf('download.html'), 'text/html; charset=utf-8');
  assert.equal(contentTypeOf('download.js'), 'text/javascript; charset=utf-8');
  assert.equal(contentTypeOf('download.mjs'), 'text/javascript; charset=utf-8');
  assert.equal(contentTypeOf('version.json'), 'application/json');
  assert.equal(contentTypeOf('LICENSE.txt'), 'text/plain; charset=utf-8');
  assert.equal(contentTypeOf('site.css'), 'text/css; charset=utf-8');
  assert.equal(contentTypeOf('x.bin'), 'application/octet-stream');
});

test('standInVersion of the origin http://127.0.0.1:5 has two platforms in order, urls and sourceTag under that origin, and 64-character sha256', () => {
  const version = standInVersion(ORIGIN);
  const platforms = Object.keys(version.ide.files);
  assert.deepEqual(platforms, ['linux-x64', 'windows-x64']);
  for (const platform of platforms) {
    const file = version.ide.files[platform];
    assert.ok(file.url.startsWith(ORIGIN), file.url);
    assert.equal(file.sha256.length, 64);
  }
  assert.ok(version.ide.sourceTag.startsWith(ORIGIN), version.ide.sourceTag);
});

test('downloadVerdict of the rows that match standInVersion gives the one line READ download: ok and failed false', () => {
  const version = standInVersion(ORIGIN);
  const verdict = downloadVerdict({ boxText: 'jawata-ide 1.0.0', rows: rowsFor(version) }, version);
  assert.deepEqual(verdict.lines, ['READ download: ok']);
  assert.equal(verdict.failed, false);
});

test('a wrong sha256 in row 2 gives the row 2 sha256 FAIL line and failed true', () => {
  const version = standInVersion(ORIGIN);
  const rows = rowsFor(version);
  rows[1] = { ...rows[1], sha256: 'bad' };
  const verdict = downloadVerdict({ boxText: 'jawata-ide 1.0.0', rows }, version);
  assert.equal(verdict.lines[0], `READ download: FAIL row 2 sha256 is bad, expected ${'b'.repeat(64)}`);
  assert.equal(verdict.failed, true);
});

test('a wrong licenceHref in row 1 names licence link', () => {
  const version = standInVersion(ORIGIN);
  const rows = rowsFor(version);
  rows[0] = { ...rows[0], licenceHref: 'other.txt' };
  const verdict = downloadVerdict({ boxText: 'jawata-ide 1.0.0', rows }, version);
  assert.ok(verdict.lines[0].includes('row 1 licence link'), verdict.lines[0]);
  assert.equal(verdict.failed, true);
});

test('a wrong sourceHref names source-tag link', () => {
  const version = standInVersion(ORIGIN);
  const rows = rowsFor(version);
  rows[1] = { ...rows[1], sourceHref: `${ORIGIN}/source/other` };
  const verdict = downloadVerdict({ boxText: 'jawata-ide 1.0.0', rows }, version);
  assert.ok(verdict.lines[0].includes('source-tag link'), verdict.lines[0]);
  assert.equal(verdict.failed, true);
});

test('one row too few gives read 1 rows, expected 2', () => {
  const version = standInVersion(ORIGIN);
  const rows = rowsFor(version).slice(0, 1);
  const verdict = downloadVerdict({ boxText: 'jawata-ide 1.0.0', rows }, version);
  assert.equal(verdict.lines[0], 'READ download: FAIL read 1 rows, expected 2');
  assert.equal(verdict.failed, true);
});

test('no rows with boxText jawata-ide has not been released yet gives the box says FAIL line', () => {
  const version = standInVersion(ORIGIN);
  const verdict = downloadVerdict({ boxText: 'jawata-ide has not been released yet', rows: [] }, version);
  assert.equal(
    verdict.lines[0],
    'READ download: FAIL box says: jawata-ide has not been released yet',
  );
  assert.equal(verdict.failed, true);
});

test('downloadLaunchEnvironment throws naming the path when the stand-in folder holds a real codex file', () => {
  const root = mkdtempSync('/tmp/dl-real-');
  try {
    const standIn = join(root, 'standin-bin');
    mkdirSync(standIn, { recursive: true });
    const realFile = join(standIn, 'codex');
    writeFileSync(realFile, '');
    const folders = { home: join(root, 'home'), standIn };
    assert.throws(
      () => downloadLaunchEnvironment({ PATH: '/usr/bin' }, folders),
      (err) => err.message.includes(realFile),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('downloadLaunchEnvironment with the folder of makeStandInPath answers PATH equal to that folder then the given system folder and HOME equal to folders.home', () => {
  const root = mkdtempSync('/tmp/dl-ok-');
  try {
    const home = join(root, 'home');
    mkdirSync(home, { recursive: true });
    const standIn = makeStandInPath(root);
    const system = mkdtempSync(join(root, 'system-'));
    const env = downloadLaunchEnvironment({ PATH: '/usr/bin' }, { home, standIn, systemDirs: [system] });
    assert.equal(env.PATH, `${standIn}:${system}`);
    assert.equal(env.HOME, home);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// openDownloadPage: the app's own page is navigated; browser.newPage is never called (Electron's debugging port refuses it).
// The export is loaded by a dynamic import inside each test, so the tests above keep running while it is missing.
function stubPage(url, calls) {
  return {
    url: () => url,
    goto: async (target) => { calls.push(target); },
  };
}

test('openDownloadPage answers the app page, goto is called once with the url and newPage is never called', async () => {
  const { openDownloadPage } = await import('./download-reads.mjs');
  const gotos = [];
  let newPageCalled = false;
  const page = stubPage('http://127.0.0.1:9344/', gotos);
  const browser = {
    newPage: async () => { newPageCalled = true; throw new Error('Not supported'); },
    pages: async () => [page],
  };
  const chosen = await openDownloadPage(browser, 'http://127.0.0.1:5/download.html');
  assert.equal(chosen, page);
  assert.deepEqual(gotos, ['http://127.0.0.1:5/download.html']);
  assert.equal(newPageCalled, false);
});

test('openDownloadPage with only pages pageChoice refuses throws no page of the app to navigate to and calls no goto', async () => {
  const { openDownloadPage } = await import('./download-reads.mjs');
  const gotos = [];
  const browser = {
    newPage: async () => { throw new Error('Not supported'); },
    pages: async () => [stubPage('https://example.com/', gotos)],
  };
  await assert.rejects(
    () => openDownloadPage(browser, 'http://127.0.0.1:5/download.html'),
    (err) => err.message === 'no page of the app to navigate to',
  );
  assert.deepEqual(gotos, []);
});

test('openDownloadPage with two pages where pageChoice picks the second calls goto on the second only', async () => {
  const { openDownloadPage } = await import('./download-reads.mjs');
  const firstGotos = [];
  const secondGotos = [];
  const second = stubPage('file:///tmp/app/index.html', secondGotos);
  const browser = {
    newPage: async () => { throw new Error('Not supported'); },
    pages: async () => [stubPage('https://example.com/', firstGotos), second],
  };
  const chosen = await openDownloadPage(browser, 'http://127.0.0.1:5/download.html');
  assert.equal(chosen, second);
  assert.deepEqual(firstGotos, []);
  assert.deepEqual(secondGotos, ['http://127.0.0.1:5/download.html']);
});

test('the driver download-page-check.mjs uses openDownloadPage and does not call browser.newPage', async () => {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const driver = readFileSync(fileURLToPath(new URL('./download-page-check.mjs', import.meta.url)), 'utf8');
  assert.ok(driver.includes('openDownloadPage('), 'driver does not call openDownloadPage(');
  assert.ok(!driver.includes('browser.newPage'), 'driver still calls browser.newPage');
});
