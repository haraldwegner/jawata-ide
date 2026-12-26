// Brand check: starts the jawata-ide window, reads the window title, the About text and the welcome page text as a person sees it (hidden parts of the
// welcome widget left out, see visibleText of brand-reads.mjs), and judges the reading with brandVerdict of brand-reads.mjs.
// Run with node. The window run belongs to the test staff. Written and syntax-checked only; never run by the developer seat.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appFailureBlock, electronLaunchArguments, pageChoice, shellFailureBlock } from './window-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';
import { brandVerdict, visibleText } from './brand-reads.mjs';

// ---- Selectors and waits. The About dialog is Theia's .theia-aboutDialog (about-dialog.js); the welcome page is Theia's getting-started widget, whose
// node has the id getting.started.widget (getting-started-widget.js lines 185 and 198). ----
const SEL = {
  shell: '#theia-app-shell',
  about: '.theia-aboutDialog',
  welcome: '[id="getting.started.widget"]',
};
const WAIT = {
  debugPortMs: 120000,
  shellMs: 120000,
  settleMs: 500,
  layoutMs: 3000,
  dialogMs: 5000,
};
const DEBUG_PORT = 9344;
const VIEWPORT = { width: 1280, height: 800 };
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/brand-app.log';
const SHOT = '/tmp/28l-ide-window-home/brand.png';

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

// Runs in the page: the tree of the element's children, a text piece as { text } and an element as { hidden, children }, where hidden is true when
// the element is not displayed (display none or visibility hidden). visibleText of brand-reads.mjs reads the tree as a person sees it.
function snapshotVisible(element) {
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return { text: node.textContent };
    const style = getComputedStyle(node);
    const hidden = style.display === 'none' || style.visibility === 'hidden';
    return { hidden, children: [...node.childNodes].map(walk) };
  };
  return { children: [...element.childNodes].map(walk) };
}

// The readers: the About dialog's text, and the welcome widget's visible tree.
const aboutReader = (page, selector) => page.$eval(selector, (element) => element.textContent);
const welcomeReader = (page, selector) => page.$eval(selector, snapshotVisible);

// Runs a palette command by its name and returns what the reader reads from the selector it opens, or null when it does not open within WAIT.dialogMs.
async function readAfterPalette(page, commandName, selector, reader = aboutReader) {
  try {
    await page.keyboard.down('Control');
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyP');
    await page.keyboard.up('Shift');
    await page.keyboard.up('Control');
    await sleep(WAIT.settleMs);
    await page.keyboard.type(commandName);
    await sleep(WAIT.settleMs);
    await page.keyboard.press('Enter');
    await page.waitForSelector(selector, { timeout: WAIT.dialogMs });
    await sleep(WAIT.settleMs);
    return await reader(page, selector);
  } catch {
    return null;
  }
}

async function main() {
  if (!existsSync(ELECTRON)) {
    console.log(`brand check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('brand check: puppeteer-core cannot be imported');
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

      const title = await page.title();
      const about = await readAfterPalette(page, 'About', SEL.about);
      await page.keyboard.press('Escape');
      const welcome = await readAfterPalette(page, 'Welcome', SEL.welcome, welcomeReader);

      const readings = { title, about, welcome: welcome === null ? null : visibleText(welcome) };
      console.log(`brand check: title "${title}"`);
      console.log(`brand check: about ${about === null ? 'not read' : 'read'}`);
      console.log(`brand check: welcome ${welcome === null ? 'not read' : 'read'}`);
      const result = brandVerdict(readings);
      for (const line of result.lines) console.log(line);
      try {
        await page.screenshot({ path: SHOT });
        console.log(`brand check: screenshot at ${SHOT}`);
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
  (error) => { console.log(`brand check: ${error.message}`); process.exitCode = 1; },
);
