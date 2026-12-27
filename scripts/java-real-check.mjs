// The real-engine Java window check (the window row `java-real-check`, run as `java-real-check-served` while the studio's live-serve job
// runs and holds the window lock): starts the built app with the jawata-java extension pointed at the REAL engine. The engine's `--lsp` is
// a bridge to a RESIDENT engine, named by the environment JAWATA_URL and JAWATA_KEY, so the server setting's env carries both, filled from
// /tmp/c4-live/serve.json (written by the studio's live-serve job and read at run time; the key is never printed or put in an argument).
// It opens Hello.java, prints one READ line per point and exits 1 on any FAIL. Exit 2 when the serve file, the app or the engine jar is missing.
// Written and syntax-checked, NOT run: the test manager runs it under the window lock while the live-serve job runs.
//
// Nothing here starts the engine itself: the app starts it through the extension. The engine process is stopped by the app's stop (stopApp).
//
// GUESSES, to be confirmed on the first run:
//  - the engine command: `java -jar <JAWATA_ENGINE_JAR> --lsp`, with JAWATA_URL and JAWATA_KEY in the setting's env (Bridge.java lines 296-313
//    take them from the environment); the values come from /tmp/c4-live/serve.json through serveReading.
//  - the process line: `ps -eo args` lists the engine as a Java runtime line that names the jar path.
//  - the Hello.java open: File > Open File in the in-app Open pop-up, as java-check.mjs does, then the editor tab is awaited.
//  - the editor colour spans: `.monaco-editor .view-line span` with the computed colour of each span; the token text is the span's text.
//  - the breakpoint: F9 with the editor focused on the line that holds `System.out.println` (Theia's toggle, bound while the editor has text
//    focus), read in the editor margin: the glyph elements (class `cgmr codicon <class>`, glyphMargin.js line 359) on that line's row carry
//    codicon-debug-breakpoint for a breakpoint (debug-source-breakpoint.js lines 141, 130, 136); the hover hint codicon-debug-hint is not one.
//  - the debug launch: F5 (Theia's Start Debugging, bound when no debug session runs) with the editor focused, and the launch.json the
//    Java folder holds (launchConfigurationText) so Start Debugging finds a configuration; the paused frame is read as before.
//  - the paused state: a threads-panel row (`.theia-debug-thread`) whose status reads `Paused on Breakpoint`, and the call-stack rows (`.theia-debug-stack-frame`), read by debugStopReading.
import { spawn, execFileSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realServerReading, realNoJdtlsReading, realColoursReading, realDebugReading, javaProgramPath, realServerSettings, serveReading, redactedLines, serveFreshReading, bridgeReading, lspInitializeBytes, fileOpenReading, notRunLine, launchConfigurationText, breakpointMarginReading, notRunBecauseLine, debugStopReading } from './java-real-reads.mjs';
import { uxLaunchEnvironment, menuItemIn } from './ux-reads.mjs';
import { commentsLaunchArguments, readDialogs, readDialogRows, readDialogButtons, dialogAction, pathFieldIn, dialogPathParts, treeRowIn, acceptButtonIn, dialogClosed } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { appFailureBlock, pageChoice } from './window-reads.mjs';

const SHOTS = '/tmp/28l-java-real-check';
const APP_LOG = join(SHOTS, 'java-real-app.log');
const DEBUG_PORT = 9348;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const ENGINE_JAR = process.env.JAWATA_ENGINE_JAR || '';
// The serve file of the studio's live-serve job: the resident engine's address and key (see the top comment).
const SERVE_JSON = '/tmp/c4-live/serve.json';
// preflightMs: how long the engine bridge pre-flight waits for its answer or its error text before it is killed.
const WAIT = { debugPortMs: 120000, engineMs: 120000, settleMs: 500, openMs: 15000, pausedMs: 60000, preflightMs: 4000, docMs: 15000, dialogMs: 1500, breakpointMs: 5000 };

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

/** The process list as `ps -eo args` writes it, one process per line. */
function processList() {
  return execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' });
}

/** A folder holding Hello.java: a class with a main method whose parameter is named args, opened as the window's folder. */
function javaFolder(root) {
  const dir = join(root, 'java-folder');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'Hello.java'), 'public class Hello {\n  public static void main(String[] args) {\n    System.out.println("hello");\n  }\n}\n');
  return dir;
}

/**
 * A screenshot of the window into SHOTS as java-real-<point>.png, and a PICTURE line with its path. A failed screenshot prints
 * its reason on the PICTURE line and changes no reading.
 */
async function shot(page, point) {
  const path = join(SHOTS, `java-real-${point}.png`);
  try {
    await page.screenshot({ path });
    console.log(`PICTURE ${path}`);
  } catch (error) {
    console.log(`PICTURE ${path} not taken: ${error.message}`);
  }
}

/**
 * The boxes of the elements matching a selector, with their trimmed text. Copied from java-check.mjs lines 82-83 (boxesOf); the
 * menu items are read this way because the Lumino menu reacts to the mouse, not to a key.
 */
const boxesOf = (page, selector) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => {
  const b = e.getBoundingClientRect();
  return { text: (e.innerText || e.textContent || '').trim(), x: b.x, y: b.y, width: b.width, height: b.height };
}), selector);

/** A mouse click at the centre of a box. Copied from java-check.mjs line 84 (clickBox). */
const clickBox = (page, box) => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

/**
 * Opens a file through File > Open File in the in-app Open pop-up. Copied from java-check.mjs lines 86-141 (openFileThroughPopUp),
 * the way java-check.mjs opens Hello.java; a step that does not finish throws an error naming it.
 */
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

/** The trimmed text of every tab label in the main editor area. Copied from java-check.mjs lines 143-146 (mainTabLabels). */
async function mainTabLabels(page) {
  return page.$$eval('#theia-main-content-panel .lm-TabBar-tabLabel', (els) => els.map((e) => e.textContent.trim()));
}

/**
 * Polls the tab labels every 500 ms until the file name is among them or the timeout passes; answers the last list read. Copied from
 * java-check.mjs lines 148-157 (waitForTabLabel).
 */
async function waitForTabLabel(page, fileName, timeoutMs) {
  const until = Date.now() + timeoutMs;
  let labels = await mainTabLabels(page);
  while (!labels.includes(fileName) && Date.now() < until) {
    await sleep(500);
    labels = await mainTabLabels(page);
  }
  return labels;
}

/** The colour and text of every token span of the editor's first lines, as the page computes them. */
async function tokenColours(page) {
  return page.evaluate(() => [...document.querySelectorAll('.monaco-editor .view-line span')]
    .filter((s) => (s.textContent || '').trim() !== '')
    .map((s) => ({ text: (s.textContent || '').trim(), colour: getComputedStyle(s).color })));
}

/**
 * Runs the whole window check and answers its exit code: 0 when every point reads ok, 1 when one fails, 2 when the check cannot start
 * (the serve file is not fresh or not readable, the engine jar or the app is missing). The serve file is checked first, before any folder or app.
 *
 * @returns {Promise<number>} the exit code
 */
async function main() {
  // The resident engine comes first: a serve file that is missing or stale stops the check before any folder or app is made.
  const serveExists = existsSync(SERVE_JSON);
  const served = serveFreshReading({ exists: serveExists, mtimeMs: serveExists ? statSync(SERVE_JSON).mtimeMs : 0, nowMs: Date.now() });
  console.log(served);
  if (served !== 'READ java-real-served: ok') return 2;
  const serve = serveReading(readFileSync(SERVE_JSON, 'utf8'));
  if (!serve.ok) {
    console.log(`FAIL java-real-check: no running engine: ${serve.why}`);
    return 2;
  }
  if (ENGINE_JAR === '' || !existsSync(ENGINE_JAR)) {
    console.log(`READ java-real-one-server: FAIL no engine jar at ${ENGINE_JAR === '' ? '(JAWATA_ENGINE_JAR is not set)' : ENGINE_JAR}`);
    return 2;
  }
  mkdirSync(SHOTS, { recursive: true });
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('java real check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`java real check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }

  // The java program is found by this process (its own JAVA_HOME and PATH), not by the app's stand-in PATH, and given as an absolute path.
  const javaPath = javaProgramPath({ javaHome: process.env.JAVA_HOME, pathText: process.env.PATH, exists: existsSync });
  if (javaPath === null) {
    console.log('READ java-real-one-server: FAIL no java program found by JAVA_HOME or PATH');
    return 1;
  }
  const results = [];

  // (0) the engine bridge pre-flight, before the app starts: the bridge is started as the extension starts it, given an initialize
  // request on its stdin, and its error stream is read after WAIT.preflightMs. Its reason is a result line; it does not stop the run.
  const preflightEnv = { ...process.env, JAWATA_URL: serve.engineUrl, JAWATA_KEY: serve.engineToken };
  const bridge = spawn(javaPath, ['-jar', ENGINE_JAR, '--lsp'], { stdio: ['pipe', 'ignore', 'pipe'], env: preflightEnv });
  let bridgeStderr = '';
  let bridgeExited = false;
  let bridgeExitCode = null;
  bridge.stderr.on('data', (chunk) => { bridgeStderr += chunk; });
  bridge.on('error', (error) => { bridgeStderr += error.message; });
  bridge.on('exit', (code) => { bridgeExited = true; bridgeExitCode = code; });
  bridge.stdin.on('error', () => {});
  bridge.stdin.write(lspInitializeBytes());
  await sleep(WAIT.preflightMs);
  if (!bridgeExited) bridge.kill();
  results.push(bridgeReading({ stderrText: bridgeStderr, exitCode: bridgeExited ? bridgeExitCode : null, secrets: [serve.engineToken] }));

  const folders = makeRunFolders('/tmp');
  const scratch = mkdtempSync('/tmp/java-real-check-');
  const opened = javaFolder(scratch);
  // The launch.json of the Java folder: Start Debugging finds the jawata configuration instead of asking for one.
  mkdirSync(join(opened, '.theia'), { recursive: true });
  writeFileSync(join(opened, '.theia', 'launch.json'), launchConfigurationText(join(opened, 'Hello.java')));
  let child = null;
  let ended = null;
  let logFd = null;
  try {
    // (1) the app environment: HOME at the run's home, PATH at one stand-in folder; a real agent program on it is refused.
    const standIn = makeStandInPath(folders.home);
    const configDir = join(folders.home, '.theia');
    mkdirSync(configDir, { recursive: true });
    writeFileSync(join(configDir, 'settings.json'), JSON.stringify(realServerSettings(ENGINE_JAR, javaPath, serve)), { mode: 0o600 });
    let env;
    try {
      assertNoRealAgent(standIn, standIn);
      env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir };
    } catch (error) {
      console.log(`java real check: could not start the app environment: ${error.message}`);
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
      console.log('READ java-real-one-server: FAIL no workbench page found');
      return 1;
    }
    const page = pages[index];
    await page.setViewport({ width: 1600, height: 1000 });

    // The engine has up to WAIT.engineMs to start; the one-server reading is taken once it is up or the time has passed.
    const engineUntil = Date.now() + WAIT.engineMs;
    let list = processList();
    while (realServerReading({ processList: list, engineJar: ENGINE_JAR }).includes('FAIL') && Date.now() < engineUntil) {
      await sleep(WAIT.settleMs * 4);
      list = processList();
    }

    // What ran when the reading fails: up to 10 process lines that mention java, with the engine token redacted, for the next run.
    const secrets = [serve.engineToken];
    const diagLines = list.split('\n').filter((l) => (ENGINE_JAR !== '' && l.includes(ENGINE_JAR)) || /(^|\s)--lsp(\s|$)/.test(l)).slice(0, 10);
    for (const line of redactedLines(diagLines, secrets)) console.log(`DIAG java-process: ${line}`);

    // Hello.java is opened through File > Open File, as java-check.mjs does, and its editor tab is awaited; a failure is kept as the line.
    let fileOpenLine = '';
    try {
      await openFileThroughPopUp(page, join(opened, 'Hello.java'));
      const tabLabels = await waitForTabLabel(page, 'Hello.java', WAIT.docMs);
      fileOpenLine = fileOpenReading({ tabLabels, fileName: 'Hello.java' });
    } catch (error) {
      fileOpenLine = `READ java-real-file-open: FAIL could not read: ${error.message}`;
    }
    results.push(fileOpenLine);
    await shot(page, 'file-open');
    await point(results, 'java-real-one-server', async () => realServerReading({ processList: list, engineJar: ENGINE_JAR }));
    await shot(page, 'one-server');
    await point(results, 'java-real-no-jdtls', async () => realNoJdtlsReading({ processList: list }));
    await shot(page, 'no-jdtls');
    if (fileOpenLine === 'READ java-real-file-open: ok') {
      await point(results, 'java-real-colours', async () => realColoursReading({ tokenColours: await tokenColours(page) }));
      await shot(page, 'colours');
    } else {
      results.push(notRunLine('java-real-colours'));
    }

    // The breakpoint is set with F9 on the editor line that holds System.out.println (Theia's toggle, bound while the editor has text
    // focus) and read in the Breakpoints panel; the debug launch starts with F5 (Start Debugging, with the launch.json written above)
    // only when that reading is ok (its READ line is named java-real-breakpoint, and the picture is java-real-breakpoint.png).
    if (fileOpenLine !== 'READ java-real-file-open: ok') {
      results.push(notRunLine('java-real-debug'));
    } else {
    const target = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.monaco-editor .view-line')];
      const row = rows.find((r) => (r.textContent || '').includes('System.out.println'));
      if (!row) return null;
      const b = row.getBoundingClientRect();
      return { x: b.x + 20, y: b.y + b.height / 2, line: rows.indexOf(row) + 1 };
    });
    let marginReading = { ok: false, line: 'READ java-real-breakpoint: FAIL no editor line holds System.out.println' };
    if (target !== null) {
      await page.mouse.click(target.x, target.y);
      await page.keyboard.press('F9');
      // The glyph elements (class `cgmr codicon <class>`, glyphMargin.js line 359) that sit on the editor line's row, polled until a breakpoint shows.
      const marginUntil = Date.now() + WAIT.breakpointMs;
      let marginClasses = [];
      while (Date.now() < marginUntil) {
        marginClasses = await page.evaluate((line) => {
          const row = document.querySelectorAll('.monaco-editor .view-line')[line - 1];
          if (!row) return [];
          const top = row.getBoundingClientRect();
          return [...document.querySelectorAll('.cgmr')]
            .filter((g) => {
              const b = g.getBoundingClientRect();
              return b.y >= top.y - 2 && b.y < top.y + top.height;
            })
            .map((g) => g.getAttribute('class') || '');
        }, target.line);
        if (marginClasses.some((classes) => classes.includes('codicon-debug-breakpoint'))) break;
        await sleep(WAIT.settleMs);
      }
      marginReading = breakpointMarginReading({ marginClasses, line: target.line });
    }
    await shot(page, 'breakpoint');
    results.push(marginReading.line);
    if (!marginReading.ok) {
      results.push(notRunBecauseLine('java-real-debug', 'no breakpoint'));
    } else {
    await point(results, 'java-real-debug', async () => {
      await page.mouse.click(target.x, target.y);
      await page.keyboard.press('F5');
      const pausedUntil = Date.now() + WAIT.pausedMs;
      // The threads-panel rows (.theia-debug-thread, debug-thread.js line 200) and the call-stack rows (.theia-debug-stack-frame, debug-stack-frame.js line 125).
      let reading = { stopped: false, frameText: '' };
      while (Date.now() < pausedUntil) {
        const rows = await page.evaluate(() => ({
          threadTexts: [...document.querySelectorAll('.theia-debug-thread')].map((e) => e.textContent || ''),
          frameTexts: [...document.querySelectorAll('.theia-debug-stack-frame')].map((e) => e.textContent || ''),
        }));
        reading = debugStopReading(rows);
        if (reading.stopped) break;
        await sleep(WAIT.settleMs);
      }
      return realDebugReading(reading);
    });
    await shot(page, 'debug');
    }
    }
  } catch (error) {
    results.push(`READ java-real-one-server: FAIL could not read: ${error.message}`);
  } finally {
    for (const line of results) console.log(line);
    if (child !== null) await stopApp(child, () => ended !== null);
    removeRunFolders(folders);
    rmSync(scratch, { recursive: true, force: true });
  }
  return results.some((line) => line.includes(': FAIL ')) ? 1 : 0;
}

process.exitCode = await main();
