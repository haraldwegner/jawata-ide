// The welcome window check (the window row `welcome-check`): starts the built app with a clean profile and no workspace, then
// reads the welcome page: the walkthrough cards, the steps of each walkthrough, and that Theia knows every step command.
// Prints one READ line per point and exits 1 on any FAIL. Written and syntax-checked, NOT run: the tester runs it under the window lock.
//
// GUESSES, to be confirmed on the first run:
//  - the selectors, taken from @theia/getting-started lib/browser/walkthrough-card.js and walkthrough-detail.js:
//    `.gs-walkthrough-card`, `.gs-walkthrough-card-title`, `.gs-walkthrough-detail-title`, `.gs-walkthrough-step-title`,
//    `.gs-walkthrough-back-link`.
//  - the welcome page opens by default when the app starts with no workspace (no folder is passed to the launch).
//  - the inversify lookup of CommandRegistry: `window.theia.container._bindingDictionary._map` holds a key that is a class
//    named CommandRegistry, and `container.get` of that key answers the registry with `getCommand`.
// A step link is never clicked: a step link would run a jawata command.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { welcomeCommandsReading, welcomeListReading, welcomeStepsReading, WALKTHROUGH_COMMANDS, WALKTHROUGHS } from './welcome-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { appFailureBlock, pageChoice, shellFailureBlock } from './window-reads.mjs';

const SHOTS = '/tmp/28l-welcome-check';
const APP_LOG = join(SHOTS, 'welcome-app.log');
const DEBUG_PORT = 9348;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, shellMs: 120000, settleMs: 500, startMs: 3000, cardMs: 30000, docMs: 15000 };
const CARD_SELECTOR = '.gs-walkthrough-card';
const CARD_TITLE_SELECTOR = '.gs-walkthrough-card-title';
const DETAIL_TITLE_SELECTOR = '.gs-walkthrough-detail-title';
const STEP_TITLE_SELECTOR = '.gs-walkthrough-step-title';
const BACK_LINK_SELECTOR = '.gs-walkthrough-back-link';
const ENGINE_MARKER = process.env.JAWATA_ENGINE_MARKER || 'jawata-mcp';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function importPuppeteer() {
  try {
    return await import('puppeteer-core');
  } catch {
    return null;
  }
}

async function jsonVersionAnswers() {
  try {
    return (await fetch(`${DEBUG_URL}/json/version`)).ok;
  } catch {
    return false;
  }
}

/** Runs one reading; a point that cannot be read is a FAIL line, not a stop, so the other points still print. */
async function point(results, name, reading) {
  try {
    results.push(await reading());
  } catch (error) {
    results.push(`READ ${name}: FAIL could not read: ${error.message}`);
  }
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('welcome check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`welcome check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }

  const folders = makeRunFolders('/tmp');
  let child = null;
  let ended = null;
  let logFd = null;
  try {
    // (1) the app environment: HOME at the run's home, PATH at one stand-in folder; a real agent program on it is refused.
    const standIn = makeStandInPath(folders.home);
    let env;
    try {
      assertNoRealAgent(standIn, standIn);
      env = uxLaunchEnvironment(process.env, { home: folders.home, standIn });
    } catch (error) {
      console.log(`welcome check: could not start the app environment: ${error.message}`);
      return 1;
    }

    // (2) the app, with the debug port, no folder (the welcome page opens by default); the log goes into the check's folder.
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
      console.log('READ welcome-list: FAIL could not find the window');
      return 1;
    }
    const page = pages[index];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);

    // (3) the welcome page: wait for its walkthrough cards; without any card, every point fails the same way.
    const results = [];
    let cards = true;
    try {
      await page.waitForSelector(CARD_SELECTOR, { timeout: WAIT.cardMs });
    } catch {
      cards = false;
    }
    if (!cards) {
      for (const name of ['welcome-list', 'welcome-steps-chat', 'welcome-steps-java', 'welcome-commands']) {
        results.push(`READ ${name}: FAIL no walkthrough card on the welcome page`);
      }
      for (const line of results) console.log(line);
      await browser.disconnect();
      return 1;
    }

    await point(results, 'welcome-list', async () => {
      const cardTitles = await page.$$eval(CARD_TITLE_SELECTOR, (els) => els.map((e) => e.textContent.trim()));
      return welcomeListReading({ cardTitles });
    });

    // A walkthrough's steps: click its card, read the detail title and the step titles, then go back to the cards.
    // Only the card and the back link are clicked; a step (or a link inside the step content) is never clicked.
    const readSteps = async (key) => {
      const name = `welcome-steps-${key}`;
      const title = WALKTHROUGHS[key].title;
      await point(results, name, async () => {
        try {
          const card = await page.evaluateHandle((t, sel, titleSel) => [...document.querySelectorAll(sel)]
            .find((c) => c.querySelector(titleSel)?.textContent.trim() === t) ?? null, title, CARD_SELECTOR, CARD_TITLE_SELECTOR);
          const element = card.asElement();
          if (element === null) throw new Error(`no card titled ${title}`);
          await element.click();
          await page.waitForSelector(DETAIL_TITLE_SELECTOR, { timeout: WAIT.docMs });
          const detailTitle = await page.$eval(DETAIL_TITLE_SELECTOR, (e) => e.textContent.trim());
          const stepTitles = await page.$$eval(STEP_TITLE_SELECTOR, (els) => els.map((e) => e.textContent.trim()));
          return welcomeStepsReading({ walkthrough: key, detailTitle, stepTitles });
        } finally {
          await (await page.$(BACK_LINK_SELECTOR))?.click();
          await page.waitForSelector(CARD_SELECTOR, { timeout: WAIT.docMs });
        }
      });
    };
    await readSteps('chat');
    await readSteps('java');

    // Theia's own command registry: the ids of the steps that Theia knows. null when the page cannot ask it.
    await point(results, 'welcome-commands', async () => {
      const known = await page.evaluate((ids) => {
        try {
          const container = window.theia && window.theia.container;
          if (!container) return null;
          const key = [...container._bindingDictionary._map.keys()].find((k) => typeof k === 'function' && k.name === 'CommandRegistry');
          if (key === undefined) return null;
          const registry = container.get(key);
          return ids.filter((id) => registry.getCommand(id));
        } catch {
          return null;
        }
      }, WALKTHROUGH_COMMANDS);
      return welcomeCommandsReading({ known });
    });

    for (const line of results) console.log(line);
    await browser.disconnect();
    return results.some((line) => line.includes(': FAIL ')) ? 1 : 0;
  } catch (error) {
    console.log(`READ welcome-list: FAIL could not read: ${error.message}`);
    return 1;
  } finally {
    if (logFd !== null) closeSync(logFd);
    if (child !== null) await stopApp(child, () => ended !== null);
    removeRunFolders(folders);
  }
}

process.exitCode = await main();
