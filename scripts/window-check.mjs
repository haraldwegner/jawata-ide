// Window check (A3): starts the jawata-ide window with its backend at --log-level=debug, and reads the plugins Theia deployed (from its deploy log),
// the window title and the command palette. Judges what it read with the pure functions of window-reads.mjs. Run with node. Not run in stage 9a.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FORBIDDEN_PALETTE_LABELS, controlTitle, verdict, appFailureBlock, electronLaunchArguments,
  pageChoice, shellFailureBlock, readingBlock, deployedPlugins, expectedPluginIds, deployLogLines,
} from './window-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';

// ---- Selectors, waits and key chords. Inferred from Theia's sources; settled at the first window run. ----
const SEL = {
  shell: '#theia-app-shell',
  paletteRow: '.quick-input-list .monaco-list-row',
};
const KEYS = {
  palette: 'F1',
  confirm: 'Enter',
  close: 'Escape',
};
const WAIT = {
  debugPortMs: 120000,
  shellMs: 120000,
  uiMs: 10000,
  settleMs: 500,
};
const DEBUG_PORT = 9341;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/app.log';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readManifest(relPath) {
  return JSON.parse(readFileSync(join(ROOT, relPath), 'utf8'));
}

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

async function readPaletteRows(page, typed) {
  await page.keyboard.press(KEYS.palette);
  await page.keyboard.type(typed);
  await sleep(WAIT.uiMs / 10);
  const rows = await page.$$eval(SEL.paletteRow, (els) => els.map((e) => e.innerText.trim()));
  await page.keyboard.press(KEYS.close);
  return rows;
}

async function main() {
  const chat = readManifest('plugins/jawata-chat/extension/package.json');
  const java = readManifest('plugins/jawata-java/extension/package.json');
  const applicationName = readManifest('package.json').theia.frontend.config.applicationName;
  const expectedIds = expectedPluginIds([chat, java]);
  const pluginsRoot = join(ROOT, 'plugins');
  const control = controlTitle(java);

  if (!existsSync(ELECTRON)) {
    console.log(`window check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('window check: puppeteer-core cannot be imported');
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
    const consoleLines = [];
    page.on('console', (msg) => consoleLines.push(`${msg.type()}: ${msg.text()}`));
    page.on('pageerror', (error) => consoleLines.push(`pageerror: ${error.message}`));
    try {
      await page.waitForSelector(SEL.shell, { timeout: WAIT.shellMs });
    } catch (error) {
      const all = [];
      for (const p of await browser.pages()) all.push({ url: p.url(), title: await p.title() });
      for (const line of shellFailureBlock(all, consoleLines)) console.log(line);
      throw error;
    }

    try {
    const deployed = deployedPlugins(readFileSync(APP_LOG, 'utf8'));
    for (const line of readingBlock('plugins', deployed.ids, 40)) console.log(line);
    for (const line of readingBlock('plugin paths', deployed.paths, 40)) console.log(line);
    console.log(`plugins batches: ${deployed.batches.join(',')}`);
    const title = await page.title();
    console.log(`title: ${title}`);
    const forbidden = [];
    for (const label of FORBIDDEN_PALETTE_LABELS) {
      forbidden.push({ label, rows: await readPaletteRows(page, label) });
    }
    const controlRows = await readPaletteRows(page, control);
    try {
      await page.screenshot({ path: '/tmp/28l-ide-window-home/last.png' });
      console.log('window check: screenshot at /tmp/28l-ide-window-home/last.png');
    } catch {
      // a screenshot that cannot be taken must not change the verdict
    }

    const result = verdict({
      plugins: { deployed, expectedIds, pluginsRoot },
      title: { text: title, name: applicationName },
      palette: { control: { title: control, rows: controlRows }, forbidden },
    });
    for (const line of result.lines) console.log(line);
    if (result.failed) for (const line of deployLogLines(readFileSync(APP_LOG, 'utf8'))) console.log(`deploy log: ${line}`);
    await browser.disconnect();
    return result.failed ? 1 : 0;
    } catch (error) {
      try {
        await page.screenshot({ path: '/tmp/28l-ide-window-home/fail.png' });
        console.log('window check: screenshot at /tmp/28l-ide-window-home/fail.png');
      } catch {
        // a screenshot that cannot be taken must not hide the reading's own error
      }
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
  (error) => { console.log(`window check: ${error.message}`); process.exitCode = 1; },
);
