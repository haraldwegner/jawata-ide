// Wizard check (W4-A): starts the jawata-ide window, opens the wizard with its palette command, and reads the six parts of the wizard
// in every frame of the page. Judges what it read with wizardVerdict of wizard-reads.mjs. Run with node. Not run in W4-A (the window run is the test manager's).
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appFailureBlock, electronLaunchArguments, pageChoice, shellFailureBlock,
} from './window-reads.mjs';
import {
  WIZARD_COMMAND_LABEL, wizardScreenshotPath, wizardVerdict, wizardLaunchEnvironment, wizardFrame, frameUrls, framesLine,
  viewPartHeight, heightVerdict,
} from './wizard-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';
import { makeStandInPath } from './agent-path.mjs';

// ---- Selectors, waits and key chords. Inferred from Theia's sources; settled at the first window run. ----
const SEL = {
  shell: '#theia-app-shell', // inferred; settled at the first window run
  wizardSection: 'section.screen-fold', // read from Wizard.tsx lines 31-37 and 195-213
  wizardHeading: 'h3', // read from Wizard.tsx lines 31-37 and 195-213
  wizardError: 'p.screen-error', // read from Wizard.tsx lines 31-37 and 195-213
};
const KEYS = {
  palette: 'F1', // inferred; settled at the first window run
  confirm: 'Enter', // inferred; settled at the first window run
  close: 'Escape', // inferred; settled at the first window run
};
const WAIT = {
  debugPortMs: 120000,
  shellMs: 120000,
  wizardMs: 30000, // inferred; settled at the first window run
  settleMs: 500,
  startMs: 3000,
  failureMs: 5000, // inferred; settled at the first window run: the wait for the door calls to fail
};
const DEBUG_PORT = 9344;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/wizard-app.log';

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

// Reads every wizard section of a frame as {heading, error, bodyText}, in page order.
async function readParts(frame) {
  return frame.$$eval(SEL.wizardSection, (sections, selectors) => sections.map((section) => {
    const heading = section.querySelector(selectors.heading);
    const error = section.querySelector(selectors.error);
    const copy = section.cloneNode(true);
    copy.querySelectorAll(`${selectors.heading}, ${selectors.error}`).forEach((node) => node.remove());
    return {
      heading: heading ? heading.innerText.trim() : '',
      error: error ? error.innerText.trim() : '',
      bodyText: copy.innerText.trim(),
    };
  }), { heading: SEL.wizardHeading, error: SEL.wizardError });
}

async function main() {
  if (!existsSync(ELECTRON)) {
    console.log(`wizard check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('wizard check: puppeteer-core cannot be imported');
    return 2;
  }

  mkdirSync(dirname(APP_LOG), { recursive: true });
  const logFd = openSync(APP_LOG, 'w');
  const folders = makeRunFolders('/tmp');
  const standIn = makeStandInPath(folders.home);
  const env = wizardLaunchEnvironment(process.env, { home: folders.home, standIn });
  const child = spawn(ELECTRON, electronLaunchArguments(ROOT, DEBUG_PORT, folders.profile), { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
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
    } catch (error) {
      const all = [];
      for (const p of await browser.pages()) all.push({ url: p.url(), title: await p.title() });
      for (const line of shellFailureBlock(all, [])) console.log(line);
      throw error;
    }
    await sleep(WAIT.startMs);

    try {
      // the wizard: open it from the palette, then wait for a frame that holds a wizard section
      await page.keyboard.press(KEYS.palette);
      await page.keyboard.type(WIZARD_COMMAND_LABEL);
      await sleep(1000);
      await page.keyboard.press(KEYS.confirm);
      try {
        await waitFor(async () => (await wizardFrame(page)) !== null, WAIT.wizardMs, 'a wizard frame');
      } catch (error) {
        console.log(framesLine(await frameUrls(page)));
        throw error;
      }
      await sleep(WAIT.failureMs);

      const frame = await wizardFrame(page);
      if (frame === null) {
        console.log(framesLine(await frameUrls(page)));
        console.log('READ wizard: no wizard frame found');
        await browser.disconnect();
        return 1;
      }
      const parts = await readParts(frame);
      const height = heightVerdict('wizard', await viewPartHeight(page, 'jawataChat.wizard'));
      try {
        await page.screenshot({ path: wizardScreenshotPath() });
      } catch (error) {
        console.log(`wizard check: no screenshot: ${error.message}`);
      }
      const verdict = wizardVerdict(parts);
      for (const line of verdict.lines) console.log(line);
      console.log(height.line);
      await browser.disconnect();
      return verdict.failed || height.failed ? 1 : 0;
    } catch (error) {
      try {
        await page.screenshot({ path: wizardScreenshotPath() });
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
  (error) => { console.log(`wizard check: ${error.message}`); process.exitCode = 1; },
);
