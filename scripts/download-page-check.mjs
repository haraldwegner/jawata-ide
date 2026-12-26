// Download page check (W4-C): serves a copy of the docs folder over http with a stand-in version.json, starts the jawata-ide window
// with its backend and opens download.html in it, then judges the download list with the pure functions of download-reads.mjs.
// Run with node. Written, not run: the first window run settles the selectors and waits marked inferred below.
import { spawn } from 'node:child_process';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { electronLaunchArguments, appFailureBlock } from './window-reads.mjs';
import {
  downloadScreenshotPath, standInVersion, contentTypeOf, downloadVerdict, downloadLaunchEnvironment, openDownloadPage,
} from './download-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';
import { makeStandInPath } from './agent-path.mjs';

// ---- Selectors, waits and key chords. Inferred from the page and Theia's sources; settled at the first window run. ----
const SEL = {
  box: '#downloads',
  row: '#downloads li',
};
const WAIT = {
  debugPortMs: 120000,
  pageMs: 15000,
  settleMs: 500,
};
const DEBUG_PORT = 9346;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/download-app.log';
const DOCS = '/tmp/28l-mcp-s13/docs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function importPuppeteer() {
  try {
    return await import('puppeteer-core');
  } catch {
    return null;
  }
}

async function waitFor(check, ms, what) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await check()) return;
    await sleep(WAIT.settleMs);
  }
  throw new Error(`timed out after ${ms} ms waiting for ${what}`);
}

async function jsonVersionAnswers() {
  try {
    const response = await fetch(`${DEBUG_URL}/json/version`);
    return response.ok;
  } catch {
    return false;
  }
}

// Serves the copy of the docs folder at siteDir; /version.json answers the stand-in version of this origin.
function startServer(siteDir) {
  return new Promise((ready, failed) => {
    const server = createServer((request, response) => {
      const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
      if (path === '/version.json') {
        response.writeHead(200, { 'Content-Type': contentTypeOf('version.json') });
        response.end(JSON.stringify(standInVersion(origin(server))));
        return;
      }
      const file = resolve(siteDir, '.' + path);
      const inside = file === siteDir || file.startsWith(siteDir + sep);
      if (!inside || !existsSync(file) || !statSync(file).isFile()) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('not found');
        return;
      }
      response.writeHead(200, { 'Content-Type': contentTypeOf(file) });
      response.end(readFileSync(file));
    });
    server.once('error', failed);
    server.listen(0, '127.0.0.1', () => ready(server));
  });
}

function origin(server) {
  return `http://127.0.0.1:${server.address().port}`;
}

async function main() {
  if (!existsSync(ELECTRON)) {
    console.log(`download check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('download check: puppeteer-core cannot be imported');
    return 2;
  }

  mkdirSync(dirname(APP_LOG), { recursive: true });
  const logFd = openSync(APP_LOG, 'w');
  const folders = makeRunFolders('/tmp');
  const siteDir = join(folders.home, 'site');
  cpSync(DOCS, siteDir, { recursive: true });
  rmSync(join(siteDir, 'version.json'), { force: true });

  // The app's PATH is one stand-in folder inside the run's HOME, removed with the run.
  const env = downloadLaunchEnvironment(process.env, { home: folders.home, standIn: makeStandInPath(folders.home) });
  const child = spawn(ELECTRON, [...electronLaunchArguments(ROOT, DEBUG_PORT, folders.profile), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
  closeSync(logFd);
  let ended = null;
  child.on('exit', (code, signal) => { ended = { code, signal }; });

  let server = null;
  try {
    server = await startServer(siteDir);
    const pageOrigin = origin(server);

    try {
      await waitFor(async () => ended !== null || (await jsonVersionAnswers()), WAIT.debugPortMs, `${DEBUG_URL}/json/version`);
      if (ended !== null) throw new Error(`the app ended before ${DEBUG_URL}/json/version answered`);
    } catch (error) {
      for (const line of appFailureBlock(ended ? ended.code : null, ended ? ended.signal : null, readFileSync(APP_LOG, 'utf8'))) console.log(line);
      throw error;
    }

    const browser = await puppeteer.default.connect({ browserURL: DEBUG_URL });
    // Electron's debugging port does not support the new-page call (Target.createTarget: Not supported): the app's own page goes to the local address
    const page = await openDownloadPage(browser, `${pageOrigin}/download.html`);
    try {
      // inferred; settled at the first window run: the list is filled by the module script, or its box text changes
      const first = await page.$eval(SEL.box, (el) => el.innerText).catch(() => '');
      await page.waitForFunction(
        (sel, before) => {
          const el = document.querySelector(sel);
          return !!el && (el.querySelector('li') !== null || el.innerText !== before);
        },
        { timeout: WAIT.pageMs },
        SEL.box,
        first,
      ).catch(() => {});

      const boxText = await page.$eval(SEL.box, (el) => el.innerText).catch(() => '');
      // inferred; settled at the first window run: a row's first link is the file, the second the licence, the third the source tag,
      // and its sha256 is the 64-hex text after "sha256 "
      const rows = await page.$$eval(SEL.row, (items) => items.map((li) => {
        const links = li.querySelectorAll('a');
        const sha = (li.innerText.match(/sha256 ([0-9a-f]{64})/) || [])[1] || '';
        return {
          url: links[0] ? links[0].getAttribute('href') : '',
          sha256: sha,
          licenceHref: links[1] ? links[1].getAttribute('href') : '',
          sourceHref: links[2] ? links[2].getAttribute('href') : '',
        };
      }));

      try {
        await page.screenshot({ path: downloadScreenshotPath() });
        console.log(`download check: screenshot at ${downloadScreenshotPath()}`);
      } catch (error) {
        console.log(`download check: no screenshot: ${error.message}`);
      }

      const result = downloadVerdict({ boxText, rows }, standInVersion(pageOrigin));
      for (const line of result.lines) console.log(line);
      await browser.disconnect();
      return result.failed ? 1 : 0;
    } catch (error) {
      try {
        await page.screenshot({ path: downloadScreenshotPath() });
      } catch {
        // a screenshot that cannot be taken must not hide the reading's own error
      }
      throw error;
    }
  } finally {
    if (server) server.close();
    child.kill();
    try {
      await waitFor(async () => ended !== null, 10000, 'the app to end');
    } catch {
      child.kill('SIGKILL');
      await sleep(WAIT.settleMs);
    }
    removeRunFolders(folders);
  }
}

main().then(
  (code) => { process.exitCode = code; },
  (error) => { console.log(`download check: ${error.message}`); process.exitCode = 1; },
);
