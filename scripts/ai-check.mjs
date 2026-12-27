// The AI window check of the 28l exit: launches the app as ux-check.mjs does (stand-in agents only, fresh HOME and profile under /tmp), reads
// the five points of the ai-check row (ai-view, ai-settings, ai-menus, ai-palette, ai-chat-jawata) and judges each with the pure readers of
// ai-reads.mjs. Prints one READ line per point and exits 1 on any FAIL. Written in this stage, NOT run: the test manager runs it under the window lock.
// Selectors marked "inferred" are read from the app's structure (Lumino and Theia class names), not from a run; the first run settles them.
// The jawata chat is a webview: its tab is found among the side-bar tabs (.lm-TabBar-tab), clicked, and its text read from the page's frames.
// That tab and frame reading is inferred too, and the DIAG lines print what it found for the next run.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiViewReading, aiSettingsReading, aiMenusReading, aiPaletteReading, chatReading, chatSeatsSkillsReading, ownNamesFromManifest, standInAgentSource } from './ai-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { appFailureBlock, pageChoice, shellFailureBlock } from './window-reads.mjs';

const SHOTS = '/tmp/28l-ai-check';
const APP_LOG = join(SHOTS, 'ai-app.log');
const DEBUG_PORT = 9347;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const MANIFEST = join(ROOT, 'plugins', 'jawata-chat', 'extension', 'package.json');
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, shellMs: 120000, settleMs: 500, startMs: 3000 };
const CONTROL_QUERY = 'Preferences: Open Settings (UI)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function jsonVersionAnswers() {
  try {
    return (await fetch(`${DEBUG_URL}/json/version`)).ok;
  } catch {
    return false;
  }
}

// A reading that cannot be made is a FAIL line, not a stop, so the other points still print.
async function point(results, name, reading) {
  try {
    results.push(await reading());
  } catch (error) {
    results.push(`READ ${name}: FAIL could not read: ${error.message}`);
  }
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  let puppeteer;
  try {
    puppeteer = await import('puppeteer-core');
  } catch {
    console.log('ai check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`ai check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }

  // The names jawata's own chat contributes, read from its manifest before the app starts; an unreadable manifest stops the check here.
  let ownNames;
  try {
    ownNames = ownNamesFromManifest(JSON.parse(readFileSync(MANIFEST, 'utf8')));
  } catch (error) {
    console.log(`ai check: cannot read the chat manifest at ${MANIFEST}: ${error.message}`);
    return 1;
  }

  const folders = makeRunFolders('/tmp');
  let child = null;
  let ended = null;
  let logFd = null;
  try {
    // The app environment: HOME at the run's home, PATH at one stand-in folder; a real agent program on it is refused.
    const standIn = makeStandInPath(folders.home);
    assertNoRealAgent(standIn, standIn);
    // The chat's agent: the stand-in agent program, written into the run's own HOME, and named by the jawataChat.agent setting of the
    // run's settings file (THEIA_CONFIG_DIR), the key the chat reads (plugins/jawata-chat/extension/package.json line 342).
    const agentPath = join(folders.home, 'bin', 'stand-in-agent.mjs');
    mkdirSync(join(folders.home, 'bin'), { recursive: true });
    writeFileSync(agentPath, standInAgentSource(process.execPath), { mode: 0o755 });
    const configDir = join(folders.home, '.theia');
    mkdirSync(configDir, { recursive: true });
    writeFileSync(join(configDir, 'settings.json'), JSON.stringify({ 'jawataChat.agent': { command: agentPath, args: [] } }));
    const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir };

    logFd = openSync(APP_LOG, 'w');
    child = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, null), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    logFd = null;
    child.on('exit', (code, signal) => { ended = { code, signal }; });
    const until = Date.now() + WAIT.debugPortMs;
    while (ended === null && !(await jsonVersionAnswers())) {
      if (Date.now() > until) throw new Error(`timed out waiting for ${DEBUG_URL}/json/version`);
      await sleep(WAIT.settleMs);
    }
    if (ended !== null) {
      for (const line of appFailureBlock(ended.code, ended.signal, readFileSync(APP_LOG, 'utf8'))) console.log(line);
      return 1;
    }

    const browser = await puppeteer.default.connect({ browserURL: DEBUG_URL });
    const pages = await browser.pages();
    const index = pageChoice(pages.map((p) => p.url()));
    if (index === -1) {
      const all = [];
      for (const p of pages) all.push({ url: p.url(), title: await p.title() });
      for (const line of shellFailureBlock(all, [])) console.log(line);
      await browser.disconnect();
      console.log('READ ai-view: FAIL could not find the window');
      return 1;
    }
    const page = pages[index];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);

    const results = [];
    const pressKey = async (key) => { await page.keyboard.press(key); await sleep(WAIT.settleMs); };
    // The palette: F1, then the query typed in; the result labels are read from the list rows (inferred selector).
    const paletteResults = async (query) => {
      await pressKey('F1');
      await page.keyboard.type(query);
      await sleep(WAIT.settleMs);
      const labels = await page.evaluate(() => [...document.querySelectorAll('.quick-input-list .monaco-list-row')]
        .map((row) => (row.innerText || row.textContent || '').trim()));
      await pressKey('Escape');
      return labels;
    };

    // ai-view: the View menu's entries and the part names of the left and right side bars (inferred selectors).
    await point(results, 'ai-view', async () => {
      const viewMenuEntries = await page.evaluate(() => {
        const bar = [...document.querySelectorAll('.lm-MenuBar-itemLabel')].find((e) => e.textContent.trim() === 'View');
        bar?.click();
        return [...document.querySelectorAll('.lm-Menu-itemLabel')].map((e) => e.textContent.trim());
      });
      await pressKey('Escape');
      const sideBarParts = await page.evaluate(() => [...document.querySelectorAll('.theia-view-container-part-header')]
        .map((e) => e.textContent.trim()));
      return aiViewReading({ viewMenuEntries, sideBarParts, ownNames });
    });

    // ai-settings: the Settings editor opened by its command, then a search for `agent` and for `ai`; the rows answer {id, label} (inferred).
    await point(results, 'ai-settings', async () => {
      await pressKey('F1');
      await page.keyboard.type('Preferences: Open Settings (UI)');
      await pressKey('Enter');
      const rowsFor = async (word) => {
        await page.evaluate((text) => {
          const box = document.querySelector('.settings-search-container input, .settings-search input');
          if (box) { box.value = text; box.dispatchEvent(new Event('input', { bubbles: true })); }
        }, word);
        await sleep(WAIT.settleMs);
        return page.evaluate(() => [...document.querySelectorAll('.setting-item [data-id], .setting-item')]
          .map((e) => ({ id: e.getAttribute('data-id') ?? '', label: (e.textContent || '').trim() })));
      };
      const rowsForAgent = await rowsFor('agent');
      const rowsForAi = await rowsFor('ai');
      return aiSettingsReading({ rowsForAgent, rowsForAi, ownNames });
    });

    // ai-menus: every menu of the menu bar, its entries read after a click (inferred selectors).
    await point(results, 'ai-menus', async () => {
      const titles = await page.evaluate(() => [...document.querySelectorAll('.lm-MenuBar-itemLabel')].map((e) => e.textContent.trim()));
      const menus = [];
      for (const title of titles) {
        const entries = await page.evaluate((name) => {
          const bar = [...document.querySelectorAll('.lm-MenuBar-itemLabel')].find((e) => e.textContent.trim() === name);
          bar?.click();
          return [...document.querySelectorAll('.lm-Menu-itemLabel')].map((e) => e.textContent.trim());
        }, title);
        menus.push({ menu: title, entries });
        await pressKey('Escape');
      }
      return aiMenusReading({ menus, ownNames });
    });

    // ai-palette: the queries AI and agent, and the control query for a command that exists; the palette is read as a list of labels.
    await point(results, 'ai-palette', async () => {
      const queryAi = await paletteResults('AI');
      const queryAgent = await paletteResults('agent');
      const control = await paletteResults(CONTROL_QUERY);
      return aiPaletteReading({ queryAi, queryAgent, control, ownNames });
    });

    // ai-chat-jawata: the side-bar tab titles, then the jawata chat tab is clicked, and the chat is read from the text of the frames of the page:
    // the chat is a webview in nested frames, and a frame whose evaluate throws is skipped (inferred selectors).
    // The chat view's `/` list: its tool button is clicked in the chat frame, and the list text is read one second later.
    const LIST_BUTTON_TITLE = 'Lists the seats and skills you can start. Typing / does the same.';
    let listButton = false;
    let listText = '';
    let tabTitles = [];
    let frameText = '';
    await point(results, 'ai-chat-jawata', async () => {
      tabTitles = await page.evaluate(() => [...document.querySelectorAll('.lm-TabBar-tab')]
        .map((e) => `${e.getAttribute('title') ?? ''} ${e.textContent ?? ''}`.trim()));
      const index = tabTitles.findIndex((title) => /jawata\s*chat/i.test(title));
      if (index !== -1) {
        await page.evaluate((i) => { [...document.querySelectorAll('.lm-TabBar-tab')][i]?.click(); }, index);
        await sleep(WAIT.settleMs + 1500);
      }
      // The `/` list opens through the tool button of the chat frame; a frame that cannot be evaluated is skipped.
      for (const frame of page.frames()) {
        if (frame === page.mainFrame()) continue;
        try {
          listButton = await frame.evaluate((title) => {
            const button = [...document.querySelectorAll('.tool-btn')].find((e) => e.getAttribute('title') === title);
            if (!button) return false;
            button.click();
            return true;
          }, LIST_BUTTON_TITLE);
        } catch {
          // a frame that cannot be evaluated is skipped
        }
        if (listButton) break;
      }
      await sleep(1000);
      const texts = [];
      for (const frame of page.frames()) {
        if (frame === page.mainFrame()) continue;
        try {
          texts.push(await frame.evaluate(() => document.body.innerText));
        } catch {
          // a frame that cannot be evaluated is skipped
        }
      }
      frameText = texts.join('\n');
      listText = frameText;
      return chatReading({ tabTitles, frameText });
    });

    // The list's headings: a missing tool button is a FAIL line naming the button, not a stop.
    await point(results, 'chat-seats-skills', async () => {
      if (!listButton) return `READ chat-seats-skills: FAIL the tool button "${LIST_BUTTON_TITLE}" was not found in the chat frame`;
      return chatSeatsSkillsReading({ listText });
    });

    // DIAG lines: what the tabs and the chat frames showed, for the next run to settle the selectors. They never carry `: FAIL `.
    console.log(`DIAG chat-tabs: ${JSON.stringify(tabTitles)}`);
    console.log(`DIAG chat-list: ${listText.slice(0, 300)}`);
    console.log(`DIAG chat-frame-text: ${frameText.slice(0, 200).replace(/\n/g, ' ')}`);
    try {
      await page.screenshot({ path: join(SHOTS, 'ai-check.png') });
    } catch {
      // the screenshot is for the next run's reading; its failure changes nothing here
    }

    for (const line of results) console.log(line);
    await browser.disconnect();
    return results.some((line) => line.includes(': FAIL ')) ? 1 : 0;
  } catch (error) {
    console.log(`ai check: ${error.message}`);
    return 1;
  } finally {
    if (logFd !== null) closeSync(logFd);
    if (child) await stopApp(child, () => ended !== null);
    removeRunFolders(folders);
  }
}

process.exitCode = await main();
