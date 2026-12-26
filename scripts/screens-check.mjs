// The Screens window check (the window row `screens-check`): starts the built app as ai-check.mjs does (stand-in agents only, a fresh
// HOME and profile under /tmp), opens the Screens view, clicks each tab and feeds the tab labels, each tab's frame text, and each of
// the 16 studio screens' marker to the readers of screens-reads.mjs. Prints one READ line per point and exits 1 on any FAIL.
// Written and syntax-checked, NOT run: no window, no build. The test manager runs it under the window lock.
//
// GUESSES (inferred, to be confirmed on the first run):
//  - the way in: the palette query SCREENS_VIEW_QUERY (F1, type, Enter); as a fallback the view's part header SCREENS_VIEW_HEADER is
//    clicked. The Screens view is the webview view jawataChat.screens (vscode/package.json:106-111), not the Theia shell.
//  - the Screens frame: the frame that holds `nav.nav-tabs` (frameHolding of wizard-reads.mjs), searched for 30 s after each way in.
//    When no frame holds it, every read is a `noPageReading` line that names the frames the driver saw.
//  - the tab selector: `button.tab` of the Screens page (App.svelte lines 427-486).
//  - the active tab: the button whose class list holds `active`.
//  - the frame text: the text of the Screens frame body after the tab is clicked.
//  - the 16 markers: the `SCREENS` entries of scripts/screens-reads.mjs, each read from its screen's own markup (line beside each entry).
//  - the context menu: a right click on the first visible text field of the Dashboard tab, closed by Escape.
//  - the About dialog: opened from the Help tab's About button, closed by its `button[aria-label="Close modal"]`.
//  - the Delete all workspaces confirm dialog: opened only when its button is present and enabled, closed by Escape. The code never
//    clicks the dialog's OK button (`.btn-confirm`), never presses Enter in that dialog, and never clicks any control that deletes,
//    starts or stops anything.
//  - the debug port 9347 and the app launch by the built electron binary, as ai-check.mjs does.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREENS, SCREENS_VIEW_HEADER, SCREENS_VIEW_QUERY, noPageReading, screenEmptyReading, screenErrorReading, screenReading, screenTabsReading, screensInReadingOrder, placeholdersFromBundle, activeTabReading, activeTabDiag, startupFrameSelector } from './screens-reads.mjs';
import { EDITOR_PROMPT_MARKER } from './screens-standin.mjs';
import { frameHolding, frameUrls, framesLine } from './wizard-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { appFailureBlock, pageChoice, shellFailureBlock } from './window-reads.mjs';

const SHOTS = '/tmp/28l-screens-check';
const APP_LOG = join(SHOTS, 'screens-app.log');
const DEBUG_PORT = 9347;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, shellMs: 120000, startMs: 3000, settleMs: 800, screensMs: 30000, pollMs: 500, loadMs: 8000 };
const TAB_SELECTOR = 'button.tab';
const ACTIVE_CLASS = 'active';
const TEXT_FIELD = 'input[type=text], input[type=search], input[type=url], input[type=email], input[type=number], input[type=password], input[type=tel], input:not([type]), textarea';
const STAND_IN = join(ROOT, 'scripts', 'screens-standin.mjs');
// The placeholder texts of the built chat bundle, read once in main (a screen's own placeholder, not an empty state).
let memoryPlaceholders = [];

/** The app's settings for this run: the stand-in as the studio's chat program with its handoff folder, and the Screens view on. */
function screensSettings(handoffDir) {
  return { jawataChat: { studio: { command: process.execPath, args: [STAND_IN, handoffDir, 'none'], handoffDir }, screens: true } };
}

/** Sends SIGTERM to the pid in the stand-in's pid file, only when the file exists and that pid answers kill(pid, 0); no other process. */
function stopStandIn(handoffDir) {
  const pidFile = join(handoffDir, 'stand-in.pid');
  if (!existsSync(pidFile)) return;
  const pid = Number.parseInt(readFileSync(pidFile, 'utf8').trim(), 10);
  if (!Number.isInteger(pid) || pid <= 0) return;
  try {
    process.kill(pid, 0);
  } catch {
    return;
  }
  process.kill(pid, 'SIGTERM');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function debugPortAnswers() {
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

const frameText = (frame) => frame.evaluate(() => document.body.innerText);

/** Whether the frame holds an element of the marker's selector whose text contains the marker's text (any element when none is given). */
async function markerFound(frame, marker) {
  return frame.$$eval(marker.selector, (elements, text) => elements.some((element) => text === null || element.textContent.includes(text)), marker.text ?? null);
}

/** The innerText of the active area (section.dashboard-main) in the frame; empty when the frame has no such area. */
async function activeAreaText(frame) {
  return frame.evaluate(() => document.querySelector('section.dashboard-main')?.innerText ?? '');
}

/** Polls until the active area's text no longer contains `Loading`, up to WAIT.loadMs; returns when it does or the time is out. */
async function waitForLoaded(frame) {
  const until = Date.now() + WAIT.loadMs;
  while (Date.now() < until) {
    if (!(await activeAreaText(frame)).includes('Loading')) return;
    await sleep(WAIT.pollMs);
  }
}

async function clickTab(frame, labels, tabName) {
  const index = labels.indexOf(tabName);
  if (index === -1) throw new Error(`no tab named ${tabName}; the tabs are ${JSON.stringify(labels)}`);
  const buttons = await frame.$$(TAB_SELECTOR);
  await buttons[index].click();
  await sleep(WAIT.settleMs);
  await waitForLoaded(frame);
}

/** The first button of the frame whose trimmed text and disabled state satisfy the test, or null. */
async function buttonWhere(frame, test) {
  for (const button of await frame.$$('button')) {
    const text = await button.evaluate((element) => element.textContent.trim());
    const disabled = await button.evaluate((element) => element.disabled);
    if (test(text, disabled)) return button;
  }
  return null;
}

async function readContextMenu(page, frame, labels) {
  await clickTab(frame, labels, 'Dashboard');
  // The first visible and enabled text field (not disabled, not readonly): a disabled field gets no context menu.
  let visible = 0;
  let enabled = 0;
  let target = null;
  for (const field of await frame.$$(TEXT_FIELD)) {
    if (!(await field.boundingBox())) continue;
    visible += 1;
    if (!(await field.evaluate((element) => !element.disabled && !element.readOnly))) continue;
    enabled += 1;
    if (target === null) target = field;
  }
  console.log(`DIAG contextmenu-fields ${visible} ${enabled}`);
  let found = false;
  if (target !== null) {
    await target.click({ button: 'right' });
    found = (await frame.waitForSelector('.context-menu[role=menu]', { timeout: 3000 }).catch(() => null)) !== null;
  }
  const text = await frameText(frame);
  await page.keyboard.press('Escape');
  await sleep(WAIT.settleMs);
  return screenReading('contextmenu', { found, text });
}

async function readAboutModal(frame, labels) {
  await clickTab(frame, labels, 'Help');
  const aboutButton = await buttonWhere(frame, (text) => text === 'About');
  if (aboutButton) await aboutButton.click();
  await sleep(WAIT.settleMs);
  const found = await markerFound(frame, SCREENS.find((screen) => screen.name === 'aboutmodal').marker);
  const text = await frameText(frame);
  const close = await frame.$('button[aria-label="Close modal"]');
  if (close) await close.click();
  await sleep(WAIT.settleMs);
  return screenReading('aboutmodal', { found, text });
}

async function readConfirmDialog(page, frame, labels) {
  await clickTab(frame, labels, 'Dashboard');
  const deleteButton = await buttonWhere(frame, (text, disabled) => text.startsWith('Delete all workspaces') && !disabled);
  let found = false;
  let text = '';
  if (deleteButton) {
    await deleteButton.click();
    found = (await frame.waitForSelector('.confirm-card', { timeout: 3000 }).catch(() => null)) !== null;
    text = await frameText(frame);
    await page.keyboard.press('Escape');
    await sleep(WAIT.settleMs);
    if (found && (await frame.$('.confirm-card')) !== null) {
      return 'READ screen-confirmdialog: FAIL the dialog did not close on Escape';
    }
  }
  return screenReading('confirmdialog', { found, text });
}

/** One studio screen's line: the special ones act on the window as above; the rest click their tab, if any, and read the marker. */
async function readScreen(screen, page, frame, labels) {
  if (screen.name === 'contextmenu') return readContextMenu(page, frame, labels);
  if (screen.name === 'aboutmodal') return readAboutModal(frame, labels);
  if (screen.name === 'confirmdialog') return readConfirmDialog(page, frame, labels);
  if (screen.tab !== null) await clickTab(frame, labels, screen.tab);
  const found = screen.name === 'app'
    ? (await frame.$$(`nav.nav-tabs ${TAB_SELECTOR}`)).length === 8
    : await markerFound(frame, screen.marker);
  return screenReading(screen.name, { found, text: await frameText(frame), areaText: await activeAreaText(frame), placeholders: memoryPlaceholders });
}

/** The frame holding the Screens tab bar, searched every poll until the timeout; null when none holds it in time. */
async function waitForScreensFrame(page, timeoutMs) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const found = await frameHolding(page, 'nav.nav-tabs');
    if (found) return found;
    await sleep(WAIT.pollMs);
  }
  return null;
}

/** Clicks the Screens view's part header in the side bar; true when a part of that header text was found and clicked. */
async function clickScreensHeader(page) {
  return page.evaluate((header) => {
    const part = [...document.querySelectorAll('.theia-view-container-part-header')].find((e) => e.textContent.trim() === header);
    if (!part) return false;
    part.click();
    return true;
  }, SCREENS_VIEW_HEADER);
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  let puppeteer;
  try {
    puppeteer = await import('puppeteer-core');
  } catch {
    console.log('screens check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`screens check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }

  const folders = makeRunFolders('/tmp');
  const results = [];
  let child = null;
  let ended = null;
  let logFd = null;
  let browser = null;
  let handoffDir = null;
  let code = 1;
  try {
    // (a) the app environment: HOME at the run's home, PATH at one stand-in folder; a real agent program on it is refused.
    const standIn = makeStandInPath(folders.home);
    assertNoRealAgent(standIn, standIn);
    // The run's own folders under the run's home: the handoff folder the stand-in writes into, and the scratch folder the window opens.
    handoffDir = join(folders.home, 'handoff');
    const scratch = join(folders.home, 'scratch-folder');
    mkdirSync(handoffDir, { recursive: true });
    mkdirSync(scratch, { recursive: true });
    // The app's settings in the run's own .theia folder, read through THEIA_CONFIG_DIR before the app starts.
    const configDir = join(folders.home, '.theia');
    mkdirSync(configDir, { recursive: true });
    writeFileSync(join(configDir, 'settings.json'), JSON.stringify(screensSettings(handoffDir)));
    const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir };

    // The app, with the debug port and the run's own profile and scratch folder; its output goes into the log file, not to this console.
    logFd = openSync(APP_LOG, 'w');
    child = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, scratch), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    logFd = null;
    child.on('exit', (exitCode, signal) => { ended = { code: exitCode, signal }; });
    const until = Date.now() + WAIT.debugPortMs;
    while (ended === null && !(await debugPortAnswers())) {
      if (Date.now() > until) throw new Error(`no debug port on ${DEBUG_URL} within ${WAIT.debugPortMs} ms`);
      await sleep(500);
    }
    if (ended !== null) {
      for (const line of appFailureBlock(ended.code, ended.signal, readFileSync(APP_LOG, 'utf8'))) results.push(line);
      return 1;
    }

    browser = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    const pages = await browser.pages();
    const index = pageChoice(pages.map((p) => p.url()));
    if (index === -1) {
      const all = [];
      for (const p of pages) all.push({ url: p.url(), title: await p.title() });
      for (const line of shellFailureBlock(all, [])) results.push(line);
      results.push('READ screens-check: FAIL could not find the window');
      return 1;
    }
    const page = pages[index];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);

    // (b) open the Screens view: the palette query first; as a fallback the view's part header. The frame holding the tab bar is the one every later read uses.
    await page.keyboard.press('F1');
    await sleep(WAIT.settleMs);
    await page.keyboard.type(SCREENS_VIEW_QUERY);
    await page.keyboard.press('Enter');
    let frame = await waitForScreensFrame(page, WAIT.screensMs);
    if (frame === null && (await clickScreensHeader(page))) {
      frame = await waitForScreensFrame(page, WAIT.screensMs);
    }

    // (c) no Screens frame: name the frames the driver saw, and give every line its FAIL.
    if (frame === null) {
      const urls = await frameUrls(page);
      results.push(framesLine(urls));
      results.push(noPageReading('tabs', urls));
      for (const screen of SCREENS) results.push(noPageReading(screen.name, urls));
      try {
        await page.screenshot({ path: join(SHOTS, 'screens-check.png') });
      } catch {
        // the screenshot is for the next run's reading; its failure changes nothing here
      }
      return 1;
    }

    // The placeholder texts of the built bundle, read once before the readings. An unreadable bundle gives none.
    try {
      memoryPlaceholders = placeholdersFromBundle(readFileSync(join(ROOT, 'plugins', 'jawata-chat', 'extension', 'dist', 'screens-webview.js'), 'utf8'));
    } catch {
      memoryPlaceholders = [];
    }
    console.log(`DIAG memory-placeholder: ${memoryPlaceholders.length} ${memoryPlaceholders.length === 0 ? 'none' : memoryPlaceholders[0].slice(0, 80)}`);

    // The tab labels, read once before any click.
    const labels = await frame.$$eval(TAB_SELECTOR, (buttons) => buttons.map((button) => button.textContent.trim()));
    await point(results, 'screen-tabs', () => screenTabsReading({ labels }));

    // The active tab before the first click: the page starts on its own tab, so this is a DIAG line only.
    const readActive = () => frame.$$eval(TAB_SELECTOR, (buttons2, cls) => buttons2.find((b) => b.classList.contains(cls))?.textContent.trim() ?? '', ACTIVE_CLASS);
    console.log(activeTabDiag(labels[0] ?? '', await readActive()));

    // Each tab: click it, poll until it reads active (clicking again at each poll while it is not), read its frame text for the empty state
    // and the error marker.
    const count = labels.length;
    for (let tabIndex = 0; tabIndex < count; tabIndex += 1) {
      const tabName = labels[tabIndex];
      const buttons = await frame.$$(TAB_SELECTOR);
      await buttons[tabIndex].click();
      await sleep(WAIT.settleMs);
      let active = await readActive();
      const until = Date.now() + WAIT.loadMs;
      while (active !== tabName && Date.now() < until) {
        await sleep(WAIT.pollMs);
        const again = await frame.$$(TAB_SELECTOR);
        await again[tabIndex].click();
        active = await readActive();
      }
      const text = await frameText(frame);
      const finalActive = await readActive();
      await point(results, `screen-active-${tabName}`, () => activeTabReading(tabName, finalActive));
      await point(results, `screen-empty-${tabName}`, () => screenEmptyReading(tabName, text, memoryPlaceholders));
      await point(results, `screen-error-${tabName}`, () => screenErrorReading(tabName, text));
    }

    // Each of the 16 studio screens, in reading order: the editor-update prompt last. Its marker is written just before it is read, so
    // the stand-in offers the prompt only now; the prompt card is read and never answered.
    // The startupproblem entry is read only from the second app below, so the loop skips it.
    for (const screen of screensInReadingOrder(SCREENS).filter((entry) => entry.name !== 'startupproblem')) {
      if (screen.name === 'editorupdateprompt') {
        writeFileSync(join(handoffDir, EDITOR_PROMPT_MARKER), '');
        const until = Date.now() + WAIT.screensMs;
        while (Date.now() < until && (await frame.$('.editor-card')) === null) await sleep(WAIT.pollMs);
      }
      await point(results, `screen-${screen.name}`, () => readScreen(screen, page, frame, labels));
    }

    // (f) a screenshot after the 16 lines are read, for the next run's reading.
    try {
      await page.screenshot({ path: join(SHOTS, 'screens-check.png') });
    } catch {
      // the screenshot is for the next run's reading; its failure changes nothing here
    }
    // (g) the startup problem: the first app is stopped; a second app starts with a stand-in that fails its handoff, and its
    // startupproblem screen is read here. Any error of the second start is one FAIL line, never a thrown error.
    await stopApp(child, () => ended !== null);
    child = null;
    stopStandIn(handoffDir);
    handoffDir = null;
    const folders2 = makeRunFolders('/tmp');
    let child2 = null;
    let ended2 = null;
    let handoffDir2 = null;
    let browser2 = null;
    try {
      handoffDir2 = join(folders2.home, 'handoff');
      const scratch2 = join(folders2.home, 'scratch-folder');
      mkdirSync(handoffDir2, { recursive: true });
      mkdirSync(scratch2, { recursive: true });
      const configDir2 = join(folders2.home, '.theia');
      mkdirSync(configDir2, { recursive: true });
      const settings2 = { jawataChat: { studio: { command: process.execPath, args: [STAND_IN, handoffDir2, 'failed', 'jawata-studio could not prepare a workspace (stand-in)'], handoffDir: handoffDir2 }, screens: true } };
      writeFileSync(join(configDir2, 'settings.json'), JSON.stringify(settings2));
      const standIn2 = makeStandInPath(folders2.home);
      const env2 = { ...uxLaunchEnvironment(process.env, { home: folders2.home, standIn: standIn2 }), THEIA_CONFIG_DIR: configDir2 };
      const logFd2 = openSync(APP_LOG, 'w');
      child2 = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders2.profile, scratch2), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd2, logFd2], env: env2 });
      closeSync(logFd2);
      child2.on('exit', (exitCode, signal) => { ended2 = { code: exitCode, signal }; });
      const until2 = Date.now() + WAIT.debugPortMs;
      while (ended2 === null && !(await debugPortAnswers())) {
        if (Date.now() > until2) throw new Error(`no debug port on ${DEBUG_URL} within ${WAIT.debugPortMs} ms`);
        await sleep(500);
      }
      browser2 = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
      const pages2 = await browser2.pages();
      const index2 = pageChoice(pages2.map((p) => p.url()));
      if (index2 === -1) throw new Error('could not find the window of the second app');
      const page2 = pages2[index2];
      await page2.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
      await sleep(WAIT.startMs);
      await page2.keyboard.press('F1');
      await sleep(WAIT.settleMs);
      await page2.keyboard.type(SCREENS_VIEW_QUERY);
      await page2.keyboard.press('Enter');
      // The startupproblem screen has no tab bar: its frame is found by its own marker selector, polled until the timeout.
      const startupSelector = startupFrameSelector(SCREENS);
      let frame2 = null;
      const until3 = Date.now() + WAIT.screensMs;
      while (frame2 === null && Date.now() < until3) {
        frame2 = await frameHolding(page2, startupSelector);
        if (frame2 === null) await sleep(WAIT.pollMs);
      }
      if (frame2 === null) throw new Error('no Screens frame in the second app');
      const startup = SCREENS.find((entry) => entry.name === 'startupproblem');
      await point(results, 'screen-startupproblem', () => readScreen(startup, page2, frame2, labels));
    } catch (error) {
      results.push(`READ screen-startupproblem: FAIL ${error.message}`);
    } finally {
      if (browser2 !== null) await browser2.disconnect();
      if (child2 !== null) await stopApp(child2, () => ended2 !== null);
      if (handoffDir2 !== null) stopStandIn(handoffDir2);
      removeRunFolders(folders2);
    }
    code = results.some((line) => line.includes(': FAIL ')) ? 1 : 0;
  } catch (error) {
    results.push(`READ screens-check: FAIL ${error.message}`);
    code = 1;
  } finally {
    // Every path prints its lines, the early returns included.
    for (const line of results) console.log(line);
    if (logFd !== null) closeSync(logFd);
    if (browser !== null) await browser.disconnect();
    // (e) the app ends (SIGTERM, then SIGKILL after the wait) before its run folders are removed.
    if (child !== null) await stopApp(child, () => ended !== null);
    // (b) the stand-in ends by its pid file, only that pid, and only when it answers; the run folders go after it.
    if (handoffDir !== null) stopStandIn(handoffDir);
    removeRunFolders(folders);
  }
  return code;
}

process.exitCode = await main();
