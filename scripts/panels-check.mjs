// Panels check: starts the jawata-ide window, reads the corner radius and the inset (margin) of the editor, side-bar and panel areas
// in the page with getComputedStyle, and judges the reading with panelsVerdict of panels-reads.mjs. Run with node. The window run belongs to the test staff.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appFailureBlock, electronLaunchArguments, pageChoice, shellFailureBlock } from './window-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';
import { panelsVerdict } from './panels-reads.mjs';
import { AREAS } from '../packages/jawata-panels/src/browser/panels-style.js';

const SEL = {
  shell: '#theia-app-shell',
};
const WAIT = {
  debugPortMs: 120000,
  shellMs: 120000,
  settleMs: 500,
  layoutMs: 3000,
};
const DEBUG_PORT = 9343;
// The same window size as the layout check, so both runs read the same layout.
const VIEWPORT = { width: 1280, height: 800 };
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/app.log';
const SHOT = '/tmp/28l-ide-window-home/panels.png';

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

// Runs in the page: for each area, the smallest corner radius and the smallest margin of its element in pixels, or null when the element is not found.
// A computed style exists for a hidden element too, so a hidden area is still read.
function readPanels(areas) {
  const px = (value) => parseFloat(value);
  return Object.fromEntries(areas.map(({ name, selector }) => {
    const element = document.querySelector(selector);
    if (element === null) return [name, null];
    const style = getComputedStyle(element);
    const radius = Math.min(
      px(style.borderTopLeftRadius),
      px(style.borderTopRightRadius),
      px(style.borderBottomRightRadius),
      px(style.borderBottomLeftRadius),
    );
    const inset = Math.min(
      px(style.marginTop),
      px(style.marginRight),
      px(style.marginBottom),
      px(style.marginLeft),
    );
    return [name, { radius, inset }];
  }));
}

async function main() {
  if (!existsSync(ELECTRON)) {
    console.log(`panels check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('panels check: puppeteer-core cannot be imported');
    return 2;
  }

  mkdirSync(dirname(APP_LOG), { recursive: true });
  const logFd = openSync(APP_LOG, 'w');
  const folders = makeRunFolders('/tmp');
  const child = spawn(ELECTRON, [...electronLaunchArguments(ROOT, DEBUG_PORT, folders.profile), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env: { ...process.env, HOME: folders.home } });
  closeSync(logFd);
  let ended = null;
  child.on('exit', (code, signal) => { ended = { code, signal }; });

  try {
    try {
      await waitFor(async () => ended !== null || (await jsonVersionAnswers()), WAIT.debugPortMs, `${DEBUG_URL}/json/version`);
      if (ended !== null) throw new Error(`the app ended before ${DEBUG_URL}/json/version answered`);
    } catch (error) {
      for (const line of appFailureBlock(ended ? ended.code : null, ended ? ended.signal : null, readFileSync(APP_LOG, 'utf8'))) console.log(line);
      throw error;
    }
    const browser = await puppeteer.default.connect({ browserURL: DEBUG_URL });
    const pages = await browser.pages();
    const index = pageChoice(pages.map((p) => p.url()));
    if (index === -1) {
      const all = [];
      for (const p of pages) all.push({ url: p.url(), title: await p.title() });
      for (const line of shellFailureBlock(all, [])) console.log(line);
      await browser.disconnect();
      return 1;
    }
    const page = pages[index];
    try {
      await page.waitForSelector(SEL.shell, { timeout: WAIT.shellMs });
      await page.setViewport(VIEWPORT);
      await sleep(WAIT.layoutMs);
      const readings = await page.evaluate(readPanels, AREAS);
      const result = panelsVerdict(readings);
      for (const line of result.lines) console.log(line);
      try {
        await page.screenshot({ path: SHOT });
        console.log(`panels check: screenshot at ${SHOT}`);
      } catch {
        // a screenshot that cannot be taken must not change the verdict
      }
      await browser.disconnect();
      return result.failed ? 1 : 0;
    } catch (error) {
      await browser.disconnect();
      throw error;
    }
  } finally {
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
  (error) => { console.log(`panels check: ${error.message}`); process.exitCode = 1; },
);
