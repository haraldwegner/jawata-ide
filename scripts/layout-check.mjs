// Layout check: starts the jawata-ide window, reads the icons of each side bar and the bars, panels and content panels around them in the
// page, and judges the reading with layoutVerdict of layout-reads.mjs. Run with node. The window run belongs to the test staff.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appFailureBlock, electronLaunchArguments, pageChoice, shellFailureBlock } from './window-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';
import { layoutVerdict } from './layout-reads.mjs';

// ---- Selectors and waits. Read from Theia 1.78.1 lib/browser/shell/side-panel-handler.js (lines 92, 109, 137, 274) and tab-bars.js (lines 697-708, 1097); the icon chain is a descendant chain since the content node sits in a row and a container. ----
const SEL = {
  shell: '#theia-app-shell',
};
const WAIT = {
  debugPortMs: 120000,
  shellMs: 120000,
  settleMs: 500,
  layoutMs: 3000,
};
const DEBUG_PORT = 9342;
// One window size for every run: the collapsed left bar needs up to (7 icons + 2 menus) * 48 = 432 px and the right one 144 px, which would squeeze an 800 px window to a 224 px editor.
const VIEWPORT = { width: 1280, height: 800 };
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/app.log';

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

// Runs in the page: the rectangles of one side bar's icons, its bar, its content panel and its side panel (null when it has no width or no height).
function readSide(side) {
  const rect = (e) => {
    const r = e.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const icons = Array.from(document.querySelectorAll(
    `.lm-TabBar.theia-app-${side} .lm-TabBar-content > .lm-TabBar-tab:not(.lm-mod-invisible) .lm-TabBar-tabIcon`,
  )).map(rect);
  const bar = document.querySelector(`.lm-TabBar.theia-app-${side}`);
  const content = document.querySelector(`#theia-${side}-content-panel`);
  const panel = document.querySelector(`#theia-${side}-side-panel`);
  const panelShown = panel !== null && panel.offsetWidth > 0 && panel.offsetHeight > 0;
  return {
    icons,
    bar: bar ? rect(bar) : null,
    panel: content ? rect(content) : null,
    content: panelShown ? rect(panel) : null,
  };
}

async function main() {
  if (!existsSync(ELECTRON)) {
    console.log(`layout check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('layout check: puppeteer-core cannot be imported');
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
      const readings = {};
      for (const side of ['left', 'right']) {
        const reading = await page.evaluate(readSide, side);
        readings[side] = reading;
        console.log(`${side} icons: ${reading.icons.length}`);
        for (const r of reading.icons) console.log(`${side} icon: ${r.left},${r.top},${r.right},${r.bottom}`);
        console.log(reading.bar ? `${side} bar: ${reading.bar.left},${reading.bar.top},${reading.bar.right},${reading.bar.bottom}` : `${side} bar: none`);
      }
      const result = layoutVerdict(readings);
      for (const line of result.lines) console.log(line);
      try {
        await page.screenshot({ path: '/tmp/28l-ide-window-home/layout.png' });
        console.log('layout check: screenshot at /tmp/28l-ide-window-home/layout.png');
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
  (error) => { console.log(`layout check: ${error.message}`); process.exitCode = 1; },
);
