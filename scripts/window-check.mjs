// Window check (A3): starts the jawata-ide window and reads the extension list, About and the command palette.
// Judges what it read with the pure functions of window-reads.mjs. Run with node. Not run in stage 9a.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FORBIDDEN_PALETTE_LABELS, expectedExtensionNames, controlTitle, verdict, appFailureBlock, electronLaunchArguments,
  pageChoice, shellFailureBlock, readingBlock,
} from './window-reads.mjs';

// ---- Selectors, waits and key chords. Inferred from Theia's sources; settled at the first window run. ----
const SEL = {
  shell: '#theia-app-shell',
  extSearch: '.theia-vsx-extensions-search-bar input',
  extRow: '.theia-vsx-extension, .vsx-extension-row',
  aboutDialog: '.theia-aboutDialog',
  paletteRow: '.quick-input-list .monaco-list-row',
};
const KEYS = {
  openExtensions: ['Control', 'Shift', 'KeyX'],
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
const PROFILE = '/tmp/28l-ide-window-profile';
const APP_LOG = '/tmp/28l-ide-window-home/app.log';
const BUILTIN_QUERY = '@builtin';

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

async function readExtensions(page) {
  await page.keyboard.down(KEYS.openExtensions[0]);
  await page.keyboard.down(KEYS.openExtensions[1]);
  await page.keyboard.press(KEYS.openExtensions[2]);
  await page.keyboard.up(KEYS.openExtensions[1]);
  await page.keyboard.up(KEYS.openExtensions[0]);
  await page.waitForSelector(SEL.extSearch, { timeout: WAIT.uiMs });
  await page.click(SEL.extSearch, { clickCount: 3 });
  await page.type(SEL.extSearch, BUILTIN_QUERY);
  await page.waitForSelector(SEL.extRow, { timeout: WAIT.uiMs });
  await sleep(WAIT.uiMs / 10);
  const texts = await page.$$eval(SEL.extRow, (els) => els.map((e) => (e.querySelector('.name') ? e.querySelector('.name').innerText : e.innerText)));
  return texts.flatMap((t) => t.split('\n')).map((l) => l.trim()).filter((l) => l.length > 0);
}

async function readAbout(page) {
  await page.keyboard.press(KEYS.palette);
  await page.keyboard.type('About');
  await page.keyboard.press(KEYS.confirm);
  await page.waitForSelector(SEL.aboutDialog, { timeout: WAIT.uiMs });
  const text = await page.$eval('.dialogBlock', (e) => e.innerText);
  await page.keyboard.press(KEYS.close);
  return text;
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
  const expectedNames = expectedExtensionNames([chat, java]);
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
  const child = spawn(ELECTRON, electronLaunchArguments(ROOT, DEBUG_PORT, PROFILE), { cwd: ROOT, stdio: ['ignore', logFd, logFd] });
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
    const shown = await readExtensions(page);
    for (const line of readingBlock('ext', shown, 40)) console.log(line);
    const aboutText = await readAbout(page);
    for (const line of readingBlock('about', aboutText.split('\n').map((l) => l.trim()).filter((l) => l.length > 0), 15)) console.log(line);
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
      extensions: { shown, expected: expectedNames },
      about: { text: aboutText, name: applicationName },
      palette: { control: { title: control, rows: controlRows }, forbidden },
    });
    for (const line of result.lines) console.log(line);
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
  }
}

main().then(
  (code) => { process.exitCode = code; },
  (error) => { console.log(`window check: ${error.message}`); process.exitCode = 1; },
);
