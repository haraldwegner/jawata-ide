// The Java window check (the window row `java-check`): starts the built app with a stand-in `redhat.java` plugin folder in
// THEIA_PLUGINS and a folder holding Hello.java, then prints one READ line per point and exits 1 on any FAIL.
// Written and syntax-checked, NOT run: the test manager runs it under the window lock.
//
// GUESSES, to be confirmed on the first run:
//  - the engine marker: JAWATA_ENGINE_MARKER defaults to `jawata-mcp`, the file name of the stand-in language server launcher
//    (a node script in the run's HOME/bin), not a real engine's command line; the stand-in's process line holds the marker.
//  - the way Hello.java is opened: by a double-click on the explorer node, as the Ctrl+P with an absolute path left the
//    quick-open box open (screenshot of the first rerun).
//  - the status-bar language mode: the first status-bar item whose text is `Java` or `Plain Text`.
//  - the view parts and explorer parts: the view-part headers of the page (the selector of ux-check.mjs).
import { spawn, execFileSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { editorOpenReading, javaServerSettings, javaViewReading, languageModeReading, noJdtlsReading, redhatRefusedReading, serverCountReading, sprintNameReading, standInLauncherSource } from './java-reads.mjs';
import { uxLaunchEnvironment, menuItemIn } from './ux-reads.mjs';
import { commentsLaunchArguments, readDialogs, readDialogRows, readDialogButtons, dialogAction, pathFieldIn, dialogPathParts, treeRowIn, acceptButtonIn, dialogClosed } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { appFailureBlock, deployedPlugins, pageChoice, shellFailureBlock } from './window-reads.mjs';

const SHOTS = '/tmp/28l-java-check';
const APP_LOG = join(SHOTS, 'java-app.log');
const DEBUG_PORT = 9347;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, shellMs: 120000, settleMs: 500, startMs: 3000, docMs: 15000, dialogMs: 1500 };
const PART_HEADER_SELECTOR = '.theia-view-container-part-header';
const STATUS_ITEM_SELECTOR = '#theia-statusBar .element';
const ENGINE_MARKER = process.env.JAWATA_ENGINE_MARKER || 'jawata-mcp';
const DROPPED_FOLDER_ID = 'redhat.java';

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

/** A stand-in `redhat.java` plugin folder: the folder name is the id the install path would deploy. */
function standInRedhatFolder(root) {
  const dir = join(root, DROPPED_FOLDER_ID);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'java', publisher: 'redhat', version: '1.0.0', main: './extension.js' }));
  writeFileSync(join(dir, 'extension.js'), 'module.exports.activate = () => {};\n');
  return root;
}

/** A folder holding Hello.java, opened as the window's folder. */
function javaFolder(root) {
  const dir = join(root, 'java-folder');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'Hello.java'), 'public class Hello {\n  public static void main(String[] args) {\n    System.out.println("hello");\n  }\n}\n');
  return dir;
}

// The boxes of the menu items and the mouse click at a box's centre: the Lumino menu reacts to the mouse, not to a key (as ux-check.mjs).
const boxesOf = (page, selector) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => {
  const b = e.getBoundingClientRect();
  return { text: (e.innerText || e.textContent || '').trim(), x: b.x, y: b.y, width: b.width, height: b.height };
}), selector);
const clickBox = (page, box) => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

// Opens a file through File > Open File in the in-app Open pop-up, the way ux-check.mjs's ux-markdown point does. A step that does not
// finish throws an error naming it.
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
  }, 'the file row of Hello.java in the Open pop-up');
  await page.mouse.click(row.x, row.y);
  let accept = null;
  await waitStep(async () => {
    accept = acceptButtonIn(await readDialogButtons(page));
    return accept !== null;
  }, 'the Open button of the Open pop-up');
  await page.mouse.click(accept.x, accept.y);
  await waitStep(async () => dialogClosed(await readDialogs(page)), 'the Open pop-up to close');
}

// The trimmed text of every tab label in the main editor area.
async function mainTabLabels(page) {
  return page.$$eval('#theia-main-content-panel .lm-TabBar-tabLabel', (els) => els.map((e) => e.textContent.trim()));
}

// Polls the tab labels every 500 ms until the file name is among them or the timeout passes; returns the last list read.
async function waitForTabLabel(page, fileName, timeoutMs) {
  const until = Date.now() + timeoutMs;
  let labels = await mainTabLabels(page);
  while (!labels.includes(fileName) && Date.now() < until) {
    await sleep(500);
    labels = await mainTabLabels(page);
  }
  return labels;
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('java check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`java check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }

  const folders = makeRunFolders('/tmp');
  const scratch = mkdtempSync('/tmp/java-check-');
  const plugins = standInRedhatFolder(join(scratch, 'extra-plugins'));
  const opened = javaFolder(scratch);
  let child = null;
  let ended = null;
  let logFd = null;
  try {
    // (1) the app environment: HOME at the run's home, PATH at one stand-in folder; a real agent program on it is refused.
    const standIn = makeStandInPath(folders.home);
    // The stand-in language server: its file name carries the engine marker, so its process line holds it; the app's user settings point at it.
    const launcher = join(folders.home, 'bin', 'jawata-mcp');
    mkdirSync(join(folders.home, 'bin'), { recursive: true });
    writeFileSync(launcher, standInLauncherSource(process.execPath), { mode: 0o755 });
    const configDir = join(folders.home, '.theia');
    mkdirSync(configDir, { recursive: true });
    writeFileSync(join(configDir, 'settings.json'), JSON.stringify(javaServerSettings(launcher)));
    let env;
    try {
      assertNoRealAgent(standIn, standIn);
      env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_PLUGINS: `local-dir:${plugins}`, THEIA_CONFIG_DIR: configDir };
    } catch (error) {
      console.log(`java check: could not start the app environment: ${error.message}`);
      return 1;
    }

    // (2) the app, with the debug port, the Java folder as its workspace; the log goes into the check's folder.
    logFd = openSync(APP_LOG, 'w');
    child = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, opened), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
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
      console.log('READ java-language: FAIL could not find the window');
      return 1;
    }
    const page = pages[index];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);

    // (3) open Hello.java through File > Open File; a failed step is the java-language point's FAIL line. Then wait for its editor tab.
    let openError = null;
    try {
      await openFileThroughPopUp(page, join(opened, 'Hello.java'));
    } catch (error) {
      openError = error;
    }
    const tabLabels = await waitForTabLabel(page, 'Hello.java', WAIT.docMs);
    await sleep(2000);
    const statusAfter = await page.$$eval(STATUS_ITEM_SELECTOR, (els) => els.map((e) => e.textContent.trim()));
    console.log(`DIAG status-bar-after-open: ${JSON.stringify(statusAfter)}`);

    const results = [];
    await point(results, 'java-language', async () => {
      if (openError !== null) throw openError;
      const opening = editorOpenReading({ tabLabels, fileName: 'Hello.java' });
      if (opening !== null) return opening;
      return languageModeReading({ mode: statusAfter.find((t) => t === 'Java' || t === 'Plain Text') ?? '' });
    });
    await point(results, 'java-view', async () => {
      const parts = await page.$$eval(PART_HEADER_SELECTOR, (els) => els.map((e) => e.textContent.trim()));
      return javaViewReading({ parts });
    });
    // The two process readers share one read of the process list.
    const processList = execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' });
    await point(results, 'java-one-server', async () => serverCountReading({ processList, engineMarker: ENGINE_MARKER }));
    await point(results, 'java-no-jdtls', async () => noJdtlsReading({ processList }));
    await point(results, 'java-redhat-refused', async () => {
      const deployed = deployedPlugins(readFileSync(APP_LOG, 'utf8'));
      return redhatRefusedReading({ deployedIds: deployed.ids, droppedFolderId: DROPPED_FOLDER_ID });
    });
    await point(results, 'java-sprint-name', async () => {
      const parts = await page.$$eval(PART_HEADER_SELECTOR, (els) => els.map((e) => e.textContent.trim()));
      return sprintNameReading({ parts });
    });

    // DIAG lines show what the status bar and the editors held, for the next run's reading; they never change the exit code.
    try {
      const statusItems = await page.$$eval(STATUS_ITEM_SELECTOR, (els) => els.map((e) => e.textContent.trim()));
      console.log(`DIAG status-bar: ${JSON.stringify(statusItems)}`);
      console.log(`DIAG editor-tabs: ${JSON.stringify(tabLabels)}`);
      await page.screenshot({ path: join(SHOTS, 'java-check.png') });
    } catch {
      // a failed DIAG read or screenshot is not a FAIL of the check
    }
    for (const line of results) console.log(line);
    await browser.disconnect();
    return results.some((line) => line.includes(': FAIL ')) ? 1 : 0;
  } catch (error) {
    console.log(`READ java-language: FAIL could not read: ${error.message}`);
    return 1;
  } finally {
    if (logFd !== null) closeSync(logFd);
    if (child !== null) await stopApp(child, () => ended !== null);
    removeRunFolders(folders);
    rmSync(scratch, { recursive: true, force: true });
  }
}

process.exitCode = await main();
