// The download page reader: judges the download list of the jawata-ide download page as read from its page.
// Reads nothing itself; it judges the rows the driver read against the stand-in version, and wraps the launch environment of agent-path.mjs.
import { launchEnvironment } from './agent-path.mjs';
import { pageChoice } from './window-reads.mjs';

const CONTENT_TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json',
  txt: 'text/plain; charset=utf-8',
  css: 'text/css; charset=utf-8',
};

export function downloadScreenshotPath() {
  return '/tmp/28l-ide-window-home/download.png';
}

// The version the stand-in server answers for /version.json, with every link under the given origin.
export function standInVersion(origin) {
  return {
    version: '4.6.44',
    minimumJava: 21,
    ide: {
      version: '1.0.0',
      sourceTag: `${origin}/source/ide-1.0.0`,
      files: {
        'linux-x64': { url: `${origin}/dl/ide-linux-x64.tar.gz`, sha256: 'a'.repeat(64) },
        'windows-x64': { url: `${origin}/dl/ide-windows-x64.zip`, sha256: 'b'.repeat(64) },
      },
    },
  };
}

// The Content-Type a file of the served folder is answered with; application/octet-stream when its extension is not listed.
export function contentTypeOf(fileName) {
  const dot = fileName.lastIndexOf('.');
  const ext = dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
  return CONTENT_TYPES[ext] ?? 'application/octet-stream';
}

// reading: {boxText, rows}, rows one per list item: {url, sha256, licenceHref, sourceHref}. version: the stand-in object.
// Answers {lines, failed} with exactly one line.
export function downloadVerdict(reading, version) {
  const platforms = Object.keys(version.ide.files);
  const rows = reading.rows ?? [];
  if (rows.length === 0) {
    return fail(`box says: ${reading.boxText}`);
  }
  if (rows.length !== platforms.length) {
    return fail(`read ${rows.length} rows, expected ${platforms.length}`);
  }
  for (let i = 0; i < platforms.length; i++) {
    const file = version.ide.files[platforms[i]];
    const row = rows[i];
    const n = i + 1;
    const cells = [
      ['url', row.url, file.url],
      ['sha256', row.sha256, file.sha256],
      ['licence link', row.licenceHref, 'LICENSE.txt'],
      ['source-tag link', row.sourceHref, version.ide.sourceTag],
    ];
    for (const [field, read, expected] of cells) {
      if (read !== expected) {
        return fail(`row ${n} ${field} is ${read}, expected ${expected}`);
      }
    }
  }
  return { lines: ['READ download: ok'], failed: false };
}

function fail(what) {
  return { lines: [`READ download: FAIL ${what}`], failed: true };
}

// The launch environment of the download check: launchEnvironment of agent-path.mjs, unchanged.
export function downloadLaunchEnvironment(baseEnv, folders) {
  return launchEnvironment(baseEnv, folders);
}

// Navigates the app's own page to the url: the page pageChoice picks, through goto. browser.newPage is never called
// (Electron's debugging port refuses it). Answers the page; throws when the app has no page to navigate.
export async function openDownloadPage(browser, url) {
  const pages = await browser.pages();
  const index = pageChoice(pages.map((p) => p.url()));
  if (index === -1) {
    throw new Error('no page of the app to navigate to');
  }
  const page = pages[index];
  await page.goto(url);
  return page;
}
