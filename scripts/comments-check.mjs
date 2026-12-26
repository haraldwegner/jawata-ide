// Comments check (W4-B): starts the jawata-ide window, reaches the Comments screen, opens a five-mark copy of the callouts fixture
// through the screen's own open dialog, and reads the document the screen shows. Judges what it read with the pure functions of
// comments-reads.mjs. Run with node. Not run in this stage: written only; the first window run settles the inferred parts.
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appFailureBlock, pageChoice, shellFailureBlock } from './window-reads.mjs';
import { fiveMarkDocument, commentsVerdict, commentsScreenshotPath, frameWithButton, failureScreenshotPath, pageLines, unfoldScreensView, openExplorer, commentsStepLine, pathFieldIn, dialogAction, dialogLine, noDialogLine, readDialogs, isTraceText, traceReport, commentsFolderFromEnv, commentsLaunchArguments, commentsShotPath, FOLDER_README_NAME, FOLDER_README_TEXT, screenPictureArguments, nativeDialogKeystrokes, holdsNativeDialog, nativePictureLine, nativeWindowLine, nativeDialogLine, noNativeDialogLine } from './comments-reads.mjs';
import { frameHolding, frameUrls, framesLine, viewPartHeight, heightVerdict } from './wizard-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';
import { launchEnvironment, makeStandInPath } from './agent-path.mjs';

// ---- Selectors, waits and key chords. Inferred from Theia's and the chat's sources; settled at the first window run. ----
const SEL = {
  shell: '#theia-app-shell', // inferred; settled at the first window run
  docBody: 'div.comments-doc', // read from Comments.tsx (the brief's fact 2)
  screenError: 'p.screen-error', // read from Comments.tsx (the brief's fact 2)
};
const TEXT = {
  tab: 'Comments', // inferred: the screens view's tab that shows the screen; settled at the first window run
  openButton: 'Open…', // read from Comments.tsx (the brief's fact 2)
};
const COMMENT_SIGN = '\u{1F4AC}'; // inferred: the speech-bubble sign the comment span begins with; settled at the first window run
const KEYS = {
  palette: 'F1', // inferred
  confirm: 'Enter', // inferred; also confirms the file dialog's location (inferred)
  close: 'Escape', // inferred
};
const WAIT = {
  debugPortMs: 120000,
  shellMs: 120000,
  docMs: 15000, // the brief's window for the document to show
  dialogMs: 1500, // inferred: time for the file dialog to take the location
  settleMs: 500,
  startMs: 3000,
  nativeMs: 15000, // the native dialog's window: time to appear after the Open button (15 s, R11c)
};
// The whole-display picture tool found by the tool check (import; scrot is not installed here).
const PICTURE_TOOL = 'import';
const DEBUG_PORT = 9345;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/comments-app.log';
const FIXTURE = '/tmp/28l-chat-merge/packages/screens/test/fixtures/callouts.md';
const DIALOG_TRACE_FILE = '/tmp/28l-dialog-trace.log';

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

// Clicks the first button of the frame whose text is the given text; answers whether one was found.
async function clickButton(frame, text) {
  return frame.evaluate((t) => {
    const button = Array.from(document.querySelectorAll('button')).find((b) => b.innerText.trim() === t);
    if (!button) return false;
    button.click();
    return true;
  }, text);
}

// Reads the document the screen shows: whether it is there, the screen's error text and the three counts of its marks.
async function readDocument(frame) {
  return frame.evaluate((sel, errSel, sign) => {
    const doc = document.querySelector(sel);
    const err = document.querySelector(errSel);
    if (!doc) return { docRead: false, errorText: err ? err.textContent.trim() : '', comment: 0, addition: 0, removal: 0 };
    const comments = Array.from(doc.querySelectorAll('span')).filter((s) => s.textContent.startsWith(`${sign} `)).length;
    return {
      docRead: true,
      errorText: err ? err.textContent.trim() : '',
      comment: comments,
      addition: doc.querySelectorAll('ins').length,
      removal: doc.querySelectorAll('del').length,
    };
  }, SEL.docBody, SEL.screenError, COMMENT_SIGN);
}

// Writes the failure screenshot and prints the window's frame lines. Never throws, so a give-up path still returns its code.
async function reportFailure(page, folderMode) {
  try {
    try {
      await page.screenshot({ path: failureScreenshotPath(folderMode) });
    } catch (error) {
      console.log(`comments check: no failure screenshot: ${error.message}`);
    }
    for (const line of await pageLines(page)) console.log(line);
  } catch (error) {
    console.log(`comments check: could not report the failure: ${error.message}`);
  }
}

// Takes the whole-display picture with PICTURE_TOOL to the check's path for the name; prints its line, or why it was not taken.
function takeNativePicture(name, folderMode) {
  const path = commentsShotPath(name, folderMode);
  rmSync(path, { force: true });
  const { command, args } = screenPictureArguments(PICTURE_TOOL, path);
  const run = spawnSync(command, args, { env: process.env, encoding: 'utf8' });
  if (run.error || run.status !== 0) {
    console.log(`comments check: no native picture: ${run.error ? run.error.message : `exit status ${run.status}`}`);
    return;
  }
  console.log(nativePictureLine(path));
}

// The names of the visible windows, one xdotool call for the ids and one per id; the check's own environment.
function listWindowNames() {
  const search = spawnSync('xdotool', ['search', '--onlyvisible', '--name', ''], { env: process.env, encoding: 'utf8' });
  const ids = search.status === 0 ? search.stdout.split('\n').filter((id) => id !== '') : [];
  return ids.map((id) => spawnSync('xdotool', ['getwindowname', id], { env: process.env, encoding: 'utf8' }).stdout.trim());
}

async function main() {
  let folder;
  try {
    folder = commentsFolderFromEnv(process.env);
  } catch (error) {
    console.log(`comments check: ${error.message}`);
    return 2;
  }
  const folderMode = folder !== null;
  if (!existsSync(ELECTRON)) {
    console.log(`comments check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('comments check: puppeteer-core cannot be imported');
    return 2;
  }

  mkdirSync(dirname(APP_LOG), { recursive: true });
  const logFd = openSync(APP_LOG, 'w');
  const folders = makeRunFolders('/tmp');
  rmSync(DIALOG_TRACE_FILE, { force: true });
  let child = null;
  let ended = null;
  let env = null;
  let page = null;
  let traceTexts = [];

  try {
    // (0) the fixture: the five-mark copy written under the run's own HOME
    const fixtureText = readFileSync(FIXTURE, 'utf8');
    const docPath = join(folders.home, 'docs', 'callouts.md');
    mkdirSync(join(folders.home, 'docs'), { recursive: true });
    writeFileSync(docPath, fiveMarkDocument(fixtureText));

    if (folderMode) {
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, FOLDER_README_NAME), FOLDER_README_TEXT);
    }

    // (1) the app environment: HOME at the run's home, PATH at one stand-in folder inside it
    try {
      env = launchEnvironment(process.env, { home: folders.home, standIn: makeStandInPath(folders.home) });
    } catch (error) {
      console.log(`READ comments: FAIL could not start the app environment: ${error.message}`);
      return 1;
    }

    child = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, folder), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    child.on('exit', (code, signal) => { ended = { code, signal }; });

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
      console.log('READ comments: FAIL could not find the window');
      return 1;
    }
    page = pages[index];
    page.on('console', (message) => {
      try {
        const text = message.text();
        if (isTraceText(text)) traceTexts.push(text);
      } catch {
        // the console handler never throws
      }
    });
    try {
      await page.waitForSelector(SEL.shell, { timeout: WAIT.shellMs });
    } catch {
      console.log(commentsStepLine(1, 'could not find the window shell'));
      await reportFailure(page, folderMode);
      await browser.disconnect();
      return 1;
    }
    await sleep(WAIT.startMs);

    // (2) the Explorer icon: a real click when it is hidden (inferred; settled at the window run)
    try {
      await waitFor(async () => {
        const action = await openExplorer(page);
        if (action === 'click') await sleep(WAIT.settleMs);
        return action !== 'absent';
      }, WAIT.docMs, 'the Explorer icon');
    } catch {
      console.log(commentsStepLine(2, 'timed out waiting for the Explorer icon'));
      await reportFailure(page, folderMode);
      await browser.disconnect();
      return 1;
    }

    // (3) the Screens view: unfolded when it is folded (inferred; settled at the window run)
    try {
      await waitFor(async () => {
        const action = await unfoldScreensView(page);
        if (action === 'click') await sleep(WAIT.settleMs);
        return action !== 'absent';
      }, WAIT.docMs, 'the Screens view');
    } catch {
      console.log(commentsStepLine(3, 'timed out waiting for the Screens view'));
      await reportFailure(page, folderMode);
      await browser.disconnect();
      return 1;
    }

    // (4) the height of the Screens view
    const height = heightVerdict('screens', await viewPartHeight(page, 'jawataChat.screens'));
    console.log(height.line);
    if (height.failed) {
      console.log(commentsStepLine(4, ''));
      await reportFailure(page, folderMode);
      await browser.disconnect();
      return 1;
    }

    // (5) the Comments tab: the tab that shows the screen (inferred)
    try {
      await waitFor(async () => {
        if ((await unfoldScreensView(page)) === 'click') await sleep(WAIT.settleMs);
        const tabFrame = await frameWithButton(page, TEXT.tab);
        return tabFrame !== null && (await clickButton(tabFrame, TEXT.tab));
      }, WAIT.docMs, `the ${TEXT.tab} tab`);
    } catch {
      console.log(framesLine(await frameUrls(page)));
      console.log(commentsStepLine(5, 'could not reach the Comments screen'));
      await reportFailure(page, folderMode);
      await browser.disconnect();
      return 1;
    }
    await sleep(WAIT.settleMs);

    // (3) the open dialog: its button, then the path typed into the dialog's location (inferred)
    const screenFrame = await frameWithButton(page, TEXT.openButton);
    if (!screenFrame || !(await clickButton(screenFrame, TEXT.openButton))) {
      console.log(commentsStepLine(6, 'could not press the Open button'));
      await reportFailure(page, folderMode);
      await browser.disconnect();
      return 1;
    }
    // (3b) the native dialog: the operating system's own file dialog, which a page screenshot cannot show
    let nativeDriven = false;
    await sleep(WAIT.nativeMs);
    takeNativePicture('comments-native', folderMode);
    const windowNames = listWindowNames();
    for (const name of windowNames) console.log(nativeWindowLine(name));
    const nativePresent = holdsNativeDialog(windowNames);
    console.log(nativeDialogLine(nativePresent));
    if (!nativePresent) {
      takeNativePicture('comments-native-absent', folderMode);
      console.log(noNativeDialogLine());
      await reportFailure(page, folderMode);
      await browser.disconnect();
      return 1;
    }
    for (const keys of nativeDialogKeystrokes(docPath)) {
      spawnSync('xdotool', keys, { env: process.env });
      await sleep(WAIT.settleMs);
    }
    await sleep(WAIT.dialogMs);
    try {
      await page.screenshot({ path: commentsShotPath('comments-open-after', folderMode) });
    } catch (error) {
      console.log(`comments check: no after-Enter screenshot: ${error.message}`);
    }
    nativeDriven = true;

    // (3c) the page-level dialog of the older branch: kept, and run only when the native dialog was not driven
    if (!nativeDriven) {
    await sleep(WAIT.dialogMs);
    try {
      await page.screenshot({ path: commentsShotPath('comments-open', folderMode) });
    } catch (error) {
      console.log(`comments check: no dialog screenshot: ${error.message}`);
    }
    console.log(dialogLine(await readDialogs(page)));
    try {
      await waitFor(async () => {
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
      }, 5000, "the open dialog's path field");
    } catch {
      console.log(noDialogLine());
      await reportFailure(page, folderMode);
      await browser.disconnect();
      return 1;
    }
    await page.keyboard.type(docPath);
    await sleep(WAIT.settleMs);
    await page.keyboard.press(KEYS.confirm);
    await sleep(WAIT.dialogMs);
    try {
      await page.screenshot({ path: commentsShotPath('comments-open-after', folderMode) });
    } catch (error) {
      console.log(`comments check: no after-Enter screenshot: ${error.message}`);
    }
    console.log('comments check: after Enter:');
    console.log(dialogLine(await readDialogs(page)));
    }

    // (4) the document the screen shows, read from the frame that holds it
    let docFrame = null;
    try {
      await waitFor(async () => {
        docFrame = await frameHolding(page, SEL.docBody);
        return docFrame !== null;
      }, WAIT.docMs, SEL.docBody);
    } catch {
      // a document that does not show is judged below
    }
    const reading = docFrame ? await readDocument(docFrame) : { docRead: false, errorText: '', comment: 0, addition: 0, removal: 0 };

    try {
      await page.screenshot({ path: commentsScreenshotPath(folderMode) });
    } catch (error) {
      console.log(`comments check: no screenshot: ${error.message}`);
    }

    const result = commentsVerdict({
      docRead: reading.docRead,
      errorText: reading.errorText,
      comment: reading.comment,
      addition: reading.addition,
      removal: reading.removal,
    });
    for (const line of result.lines) console.log(line);
    if (result.failed) {
      console.log(commentsStepLine(7, ''));
      await reportFailure(page, folderMode);
    }
    await browser.disconnect();
    return result.failed ? 1 : 0;
  } catch (error) {
    console.log(commentsStepLine(8, error.message));
    if (page !== null) await reportFailure(page, folderMode);
    return 1;
  } finally {
    if (child) {
      let traceFile = '';
      try {
        if (existsSync(DIALOG_TRACE_FILE)) traceFile = readFileSync(DIALOG_TRACE_FILE, 'utf8');
      } catch {
        traceFile = '';
      }
      for (const line of traceReport(traceTexts, traceFile)) console.log(line);
    }
    if (child) {
      child.kill();
      try {
        await waitFor(async () => ended !== null, 10000, 'the app to end');
      } catch {
        child.kill('SIGKILL');
        await sleep(WAIT.settleMs);
      }
    }
    removeRunFolders(folders);
  }
}

main().then(
  (code) => { process.exitCode = code; },
  (error) => { console.log(`comments check: ${error.message}`); process.exitCode = 1; },
);
