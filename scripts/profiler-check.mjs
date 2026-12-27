// The profiler window check (the clause "the profiler page names the hottest methods", D10c): starts the built app against the resident
// engine (the serve file of the studio's live-serve job), opens Loop.java, starts it under the jawata debugger (F5), runs the palette
// command `jawata Java: Profile the Running Program`, records in the profile panel and reads the first row. Prints PICTURE and one READ
// line; NOT BUILT when no program runs under the debugger. Exit 0 on ok, 1 on FAIL or NOT BUILT, 2 when it could not run.
// Written and syntax-checked, NOT run: the test manager runs it under the window lock while the live-serve job runs.
//
// Copied means (by name and line, from scripts/java-real-check.mjs as it stands): boxesOf and clickBox (lines 101-107), openFileThroughPopUp
// (lines 113-168), mainTabLabels and waitForTabLabel (lines 169-185). java-real-check.mjs runs its main on import, so they are copied, not imported.
// Start and stop: as java-real-check.mjs (spawn with uxLaunchEnvironment, stopApp, removeRunFolders).
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveFreshReading, serveReading, javaProgramPath, realServerSettings, launchConfigurationText } from './java-real-reads.mjs';
import { menuItemIn, uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments, readDialogs, readDialogRows, readDialogButtons, dialogAction, pathFieldIn, dialogPathParts, treeRowIn, acceptButtonIn, dialogClosed } from './comments-reads.mjs';
import { frameHolding } from './wizard-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { pageChoice } from './window-reads.mjs';
import { loopClassText, profileRowsReading, notBuiltLine, pictureLine, noSessionReading, failWithPicture } from './profiler-reads.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const SHOTS = '/tmp/28l-profiler-check';
const DEBUG_PORT = 9350;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ENGINE_JAR = process.env.JAWATA_ENGINE_JAR || '';
const SERVE_JSON = '/tmp/c4-live/serve.json';
const PROFILE_TITLE = 'jawata Java: Profile the Running Program';
const WAIT = { debugPortMs: 120000, settleMs: 500, dialogMs: 1500, docMs: 15000, profileMs: 60000, pollMs: 500, menuMs: 30000 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The boxes of the elements matching a selector. Copied from java-real-check.mjs lines 101-106. */
const boxesOf = (page, selector) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => {
  const b = e.getBoundingClientRect();
  return { text: (e.innerText || e.textContent || '').trim(), x: b.x, y: b.y, width: b.width, height: b.height };
}), selector);

/** A mouse click at a box's centre. Copied from java-real-check.mjs line 107. */
const clickBox = (page, box) => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

/** Opens a file through File > Open File in the in-app Open pop-up. Copied from java-real-check.mjs lines 113-168 (openFileThroughPopUp). */
async function openFileThroughPopUp(page, filePath) {
  const waitStep = async (check, step) => {
    const until = Date.now() + WAIT.docMs;
    while (Date.now() < until) {
      if (await check()) return;
      await sleep(WAIT.settleMs);
    }
    throw new Error(`the Open File step did not finish: ${step}`);
  };
  const fileItem = menuItemIn(await boxesOf(page, '.lm-MenuBar-item'), 'File');
  if (fileItem === null) throw new Error('the menu bar has no File item');
  await clickBox(page, fileItem);
  await sleep(WAIT.settleMs);
  const openItem = menuItemIn(await boxesOf(page, '.lm-Menu-item'), 'Open File');
  if (openItem === null) throw new Error('the File menu has no Open File item');
  await clickBox(page, openItem);
  await sleep(WAIT.dialogMs);
  await waitStep(async () => {
    const modals = await readDialogs(page);
    const action = dialogAction(modals);
    if (action === 'toggle') {
      await page.click('.theia-LocationInputToggle');
      await sleep(WAIT.settleMs);
      return false;
    }
    if (action === 'type') {
      await page.focus(pathFieldIn(modals));
      return true;
    }
    return false;
  }, 'the Open pop-up path field');
  const dialogFolder = dialogPathParts(filePath).folder;
  const dialogName = dialogPathParts(filePath).name;
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.type(dialogFolder);
  await sleep(WAIT.settleMs);
  await page.keyboard.press('Enter');
  await sleep(WAIT.dialogMs);
  let row = null;
  await waitStep(async () => {
    row = treeRowIn(await readDialogRows(page), dialogName);
    return row !== null;
  }, 'the file row of Loop.java in the Open pop-up');
  await page.mouse.click(row.x, row.y);
  let accept = null;
  await waitStep(async () => {
    accept = acceptButtonIn(await readDialogButtons(page));
    return accept !== null;
  }, 'the Open button of the Open pop-up');
  await page.mouse.click(accept.x, accept.y);
  await waitStep(async () => dialogClosed(await readDialogs(page)), 'the Open pop-up to close');
}

/** The trimmed text of every main editor tab label. Copied from java-real-check.mjs lines 169-175 (mainTabLabels). */
async function mainTabLabels(page) {
  return page.$$eval('#theia-main-content-panel .lm-TabBar-tabLabel', (els) => els.map((e) => e.textContent.trim()));
}

/** Polls the tab labels until the file name is among them or the timeout passes. Copied from java-real-check.mjs lines 176-185 (waitForTabLabel). */
async function waitForTabLabel(page, fileName, timeoutMs) {
  const until = Date.now() + timeoutMs;
  let labels = await mainTabLabels(page);
  while (!labels.includes(fileName) && Date.now() < until) {
    await sleep(500);
    labels = await mainTabLabels(page);
  }
  return labels;
}

/** Writes Loop.java and the launch configuration (.theia/launch.json) into the check's folder. */
function writeCheckFolder() {
  rmSync(SHOTS, { recursive: true, force: true });
  mkdirSync(join(SHOTS, '.theia'), { recursive: true });
  const loop = join(SHOTS, 'Loop.java');
  writeFileSync(loop, loopClassText());
  writeFileSync(join(SHOTS, '.theia', 'launch.json'), launchConfigurationText(loop));
  return SHOTS;
}

/** Polls until the profile frame holds one of the given things, or the timeout passes; answers the frame or null. */
async function frameAfter(page, selector, timeoutMs) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const frame = await frameHolding(page, selector);
    if (frame) return frame;
    await sleep(WAIT.pollMs);
  }
  return null;
}

/** A PNG of the window into the check's folder, printed as a PICTURE line. */
async function shot(page, name) {
  const path = join(SHOTS, `profiler-${name}.png`);
  await page.screenshot({ path });
  return path;
}

async function main() {
  const serveExists = existsSync(SERVE_JSON);
  const served = serveFreshReading({ exists: serveExists, mtimeMs: serveExists ? statSync(SERVE_JSON).mtimeMs : 0, nowMs: Date.now() });
  if (!serveExists) {
    console.log(`FAIL profiler-check: no running engine: ${SERVE_JSON} is missing`);
    return 2;
  }
  if (served !== 'READ java-real-served: ok') {
    console.log(`FAIL profiler-check: no running engine: ${served}`);
    return 2;
  }
  const serve = serveReading(readFileSync(SERVE_JSON, 'utf8'));
  if (!serve.ok) {
    console.log(`FAIL profiler-check: no running engine: ${serve.why}`);
    return 2;
  }
  if (ENGINE_JAR === '' || !existsSync(ENGINE_JAR)) {
    console.log(`FAIL profiler-check: no engine jar at ${ENGINE_JAR === '' ? '(JAWATA_ENGINE_JAR is not set)' : ENGINE_JAR}`);
    return 2;
  }
  const javaPath = javaProgramPath({ javaHome: process.env.JAVA_HOME, pathText: process.env.PATH, exists: existsSync });
  if (javaPath === null) {
    console.log('FAIL profiler-check: no java program found by JAVA_HOME or PATH');
    return 2;
  }
  let puppeteer;
  try {
    puppeteer = await import('puppeteer-core');
  } catch {
    console.log('FAIL profiler-check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`FAIL profiler-check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }

  const folder = writeCheckFolder();
  const folders = makeRunFolders('/tmp');
  const configDir = join(folders.home, '.theia');
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(configDir, 'settings.json'), JSON.stringify(realServerSettings(ENGINE_JAR, javaPath, serve)), { mode: 0o600 });
  const standIn = makeStandInPath(folders.home);
  let child = null;
  let ended = null;
  let logFd = null;
  let code = 2;
  let browser = null;
  let ran = false;
  let page = null;
  try {
    assertNoRealAgent(standIn, standIn);
    const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir };
    logFd = openSync(join(SHOTS, 'profiler-app.log'), 'w');
    child = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, folder), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    logFd = null;
    child.on('exit', (exitCode, signal) => { ended = { code: exitCode, signal }; });
    const until = Date.now() + WAIT.debugPortMs;
    while (ended === null && !(await fetch(`${DEBUG_URL}/json/version`).then((r) => r.ok, () => false))) {
      if (Date.now() > until) throw new Error(`no debug port on ${DEBUG_URL} within ${WAIT.debugPortMs} ms`);
      await sleep(500);
    }
    if (ended !== null) throw new Error(`the app ended before its debug port answered (exit ${ended.code})`);
    browser = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    const pages = await browser.pages();
    const index = pageChoice(pages.map((p) => p.url()));
    if (index === -1) throw new Error('could not find the window');
    page = pages[index];
    ran = true;
    await page.setViewport({ width: 1600, height: 1000 });
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.debugPortMs });
    // The menu bar must hold its File item before the Open File step reads it: poll for at most menuMs.
    const menuUntil = Date.now() + WAIT.menuMs;
    while (menuItemIn(await boxesOf(page, '.lm-MenuBar-item'), 'File') === null && Date.now() < menuUntil) {
      await sleep(WAIT.pollMs);
    }

    // Loop.java is opened, then F5 with the editor focused starts it under the debugger.
    await openFileThroughPopUp(page, join(folder, 'Loop.java'));
    await waitForTabLabel(page, 'Loop.java', WAIT.docMs);
    await page.keyboard.press('F5');
    await sleep(WAIT.dialogMs);

    // The palette command that records the profile; the panel opens as a webview frame.
    await page.keyboard.down('Control');
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyP');
    await page.keyboard.up('Shift');
    await page.keyboard.up('Control');
    await page.keyboard.type(PROFILE_TITLE);
    await sleep(WAIT.settleMs);
    await page.keyboard.press('Enter');

    const frame = await frameAfter(page, '.profile-record', WAIT.profileMs);
    if (frame === null) {
      console.log(notBuiltLine('the profile panel did not open, so there is no record button to press (the palette command is packages/vscode-java/package.json line 84)'));
      code = 1;
      return code;
    }
    await frame.click('.profile-record');
    const until2 = Date.now() + WAIT.profileMs;
    let frameText = '';
    while (Date.now() < until2) {
      frameText = await frame.evaluate(() => document.body.innerText);
      if (noSessionReading(frameText)) break;
      if (await frame.$('.profile-row, .profile-failed')) break;
      await sleep(WAIT.pollMs);
    }
    if (noSessionReading(frameText)) {
      console.log(notBuiltLine('no program runs under the jawata debugger: the panel says so (packages/vscode-java/src/profileHost.ts line 21); the F5 start did not make a session'));
      code = 1;
      return code;
    }
    const rowNames = await frame.$$eval('.profile-row', (rows) => rows.map((r) => (r.querySelector('button.profile-open, span.profile-nosource')?.textContent || '').trim()));
    const picture = await shot(page, 'profile');
    console.log(pictureLine(picture));
    const reading = profileRowsReading({ frameText, rowNames, failedText: '' });
    console.log(reading.line);
    code = reading.ok ? 0 : 1;
  } catch (error) {
    // A failure after the page exists is photographed first; a failed screenshot must not hide the FAIL line, so it then prints alone.
    const message = `could not run: ${error.message}`;
    const failShot = join(SHOTS, 'profiler-fail.png');
    let photographed = false;
    if (page !== null) {
      try {
        await page.screenshot({ path: failShot });
        photographed = true;
      } catch {
        photographed = false;
      }
    }
    console.log(photographed ? failWithPicture(message, failShot) : `FAIL profiler-check: ${message}`);
    code = ran ? 1 : 2;
  } finally {
    if (browser !== null) await browser.disconnect();
    if (child !== null) await stopApp(child, () => ended !== null);
    removeRunFolders(folders);
  }
  return code;
}

process.exitCode = await main();
