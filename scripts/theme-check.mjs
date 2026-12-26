// Theme check (S9d): starts the jawata-ide window with its backend at --log-level=debug, and reads the body classes, the colour theme picker,
// the plugins Theia deployed (from its deploy log) and the third-party notices page. Judges what it read with the pure functions of
// theme-reads.mjs. Run with node. Not run in stage 9d.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appFailureBlock, electronLaunchArguments, pageChoice, shellFailureBlock,
  deployedPlugins, expectedPluginIds, deployLogLines,
} from './window-reads.mjs';
import { PICKER_COMMAND_LABEL, NOTICES_COMMAND_LABEL, screenshotPath, themeVerdict } from './theme-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';

// ---- Selectors, waits and key chords. Inferred from Theia's sources; settled at the first window run. ----
const SEL = {
  shell: '#theia-app-shell',
  paletteRow: '.quick-input-list .monaco-list-row',
  noticesView: '[id="jawata-ide.thirdPartyNotices"] pre',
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
  startMs: 3000,
};
const DEBUG_PORT = 9343;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/app.log';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readManifest(relPath) {
  return JSON.parse(readFileSync(join(ROOT, relPath), 'utf8'));
}

// Answers the manifests of every plugins/<name>/extension/package.json, keyed by the lower-case name of each manifest.
function readPluginManifests() {
  const manifests = {};
  const pluginsRoot = join(ROOT, 'plugins');
  for (const name of readdirSync(pluginsRoot)) {
    const file = join(pluginsRoot, name, 'extension', 'package.json');
    if (!existsSync(file)) continue;
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    manifests[String(manifest.name).toLowerCase()] = manifest;
  }
  return manifests;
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
  const expectedIds = expectedPluginIds([chat, java]);
  const pluginsRoot = join(ROOT, 'plugins');
  const manifests = readPluginManifests();

  if (!existsSync(ELECTRON)) {
    console.log(`theme check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('theme check: puppeteer-core cannot be imported');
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
    await sleep(WAIT.startMs);

    try {
      // (1) the body classes of the window
      const bodyClasses = await page.evaluate(() => Array.from(document.body.classList));
      console.log(`body classes: ${bodyClasses.join(' ')}`);

      // (2) the colour theme picker: the rows, and which of them is focused
      await page.keyboard.press(KEYS.palette);
      await page.keyboard.type(PICKER_COMMAND_LABEL);
      await sleep(1000);
      await page.keyboard.press(KEYS.confirm);
      try {
        await page.waitForFunction(
          (sel) => Array.from(document.querySelectorAll(sel)).some((e) => e.innerText.includes('jawata-ultra')),
          { timeout: WAIT.uiMs },
          SEL.paletteRow,
        );
      } catch {
        // a timeout leaves the rows as they are read
      }
      const pickerRows = await page.$$eval(SEL.paletteRow, (els) => els.map((e) => ({ text: e.innerText.trim(), classes: Array.from(e.classList) })));
      for (const row of pickerRows) console.log(`picker row: ${row.text} | ${row.classes.join(' ')}`);
      await page.keyboard.press(KEYS.close);
      await sleep(1000);

      // (3) the plugins Theia deployed, and the manifests of the plugins in the repository
      const deployed = deployedPlugins(readFileSync(APP_LOG, 'utf8'));
      console.log(`deployed plugins: ${deployed.ids.join(',')}`);

      // (4) the notices page: the command in the palette, and the text of the page it opens
      const noticesRows = await readPaletteRows(page, NOTICES_COMMAND_LABEL);
      await page.keyboard.press(KEYS.palette);
      await page.keyboard.type(NOTICES_COMMAND_LABEL);
      await sleep(1000);
      await page.keyboard.press(KEYS.confirm);
      try {
        await page.waitForSelector(SEL.noticesView, { timeout: WAIT.uiMs });
      } catch {
        // a page that does not open is judged by the reading below
      }
      const noticesText = await page.$eval(SEL.noticesView, (el) => el.innerText).catch(() => '');
      console.log(`notices text length: ${noticesText.length}`);

      try {
        await page.screenshot({ path: screenshotPath(folders.profile) });
        console.log(`theme check: screenshot at ${screenshotPath(folders.profile)}`);
      } catch (error) {
        console.log(`theme check: no screenshot: ${error.message}`);
      }

      const result = themeVerdict({
        theme: { classes: bodyClasses },
        picker: { rows: pickerRows },
        extensions: { deployed, expectedIds, pluginsRoot, manifests },
        notices: { rows: noticesRows, text: noticesText },
      });
      for (const line of result.lines) console.log(line);
      if (result.failed) for (const line of deployLogLines(readFileSync(APP_LOG, 'utf8'))) console.log(`deploy log: ${line}`);
      await browser.disconnect();
      return result.failed ? 1 : 0;
    } catch (error) {
      try {
        await page.screenshot({ path: screenshotPath(folders.profile) });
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
  (error) => { console.log(`theme check: ${error.message}`); process.exitCode = 1; },
);
