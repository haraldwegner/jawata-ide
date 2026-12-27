// The Maven window check (the window row java-maven, with a removed run as its second start): starts the built app with the real
// engine of JAWATA_ENGINE_JAR through the setting jawataJava.server, in a fresh HOME and profile under /tmp, with a Maven folder
// (pom.xml and src/main/java/Hello.java) as its workspace. It prints one READ line per point:
//  - READ java-maven-views: the Explorer parts hold the Java Projects view and the Maven view (mavenViewsReading);
//  - READ java-create-project: the palette command Create Java Project writes pom.xml into a new folder and the project name is shown
//    (createProjectReading); the folder is answered in the Open pop-up the command opens after its four prompts;
//  - READ java-welcome-offers: the two Explorer views' empty-state texts are on the page, the texts from the manifest (welcomeOffersReading);
//  - READ java-maven-loads: the served run after the create step: exactly one bridge line of the resident engine in the process list, no
//    toast on the page, no activation failure in the app log of this run (mavenLoadsReading); the engine is the one in /tmp/c4-live/serve.json,
//    whose address and key go into the setting's env (realServerSettings), never printed;
//  - READ java-removed-none: a second start with jawata-java left out of the plugins shows no Maven view, no offer and no palette
//    command (removedNoneReading).
// Each point also prints `PICTURE <path>` (a screenshot in SHOTS, kept). A FAIL of java-removed-none prints up to 10 `DIAG removed-parts`
// lines of the parts and the palette rows read. Exits 2 when the engine jar is missing, the app could not start or no java program is
// found, 1 on any FAIL, else 0.
// Written and syntax-checked, NOT run: the test manager runs it under the window lock.
//
// GUESSES (inferred, to be confirmed on the first run):
//  - the engine: the setting jawataJava.server = { command: <absolute java>, args: ['-jar', <JAWATA_ENGINE_JAR>, '--lsp'] }; the form that
//    packages/vscode-java launch.ts (lines 28-38) reads; the key and its shape were not traced again in this hire.
//  - the plugins of the removed run: the app's `--plugins=local-dir:<folder>` argument is replaced by the copy's folder
//    (launchArgumentsWithPlugins); the app reads only that argument (plugin-cli-contribution.js lines 54-58).
//  - the create step: the palette (F1) with the query Create Java Project and Enter; then the four prompts of createProjectCommand.ts
//    (showInputBox, in this order: group id, artifact id, version, Java version); each prompt box is prefilled, so the driver selects all
//    (Control+A) and types the answer, then Enter. The answers are in CREATE_ANSWERS.
//  - the folder of the create command: showOpenDialog (canSelectFolders), its openLabel read from the built extension file (openLabelOf),
//    answered in the in-app Open pop-up: the parent folder is typed in the path field (pickerAnswerPath), Enter, then the accept
//    button of that label is clicked (acceptButtonLabelled).
//  - the palette list of the removed run: the rows of `.quick-input-list .monaco-list-row`.
//  - the empty-state offers: the part Java Projects or Maven is clicked when its offer is not on the page yet; the offers are the
//    manifest's viewsWelcome texts (viewWelcomeOffers), read from plugins/jawata-java/extension/package.json.
//  - the parts: the view-part headers `.theia-view-container-part-header` (the selector of screens-check.mjs).
//  - the removed run's plugins: the repository's plugins folder copied to /tmp/28l-java-maven/plugins-without-java with the folder
//    jawata-java left out (fs.cpSync with a filter), and the app's --plugins= argument pointing at that copy.
import { execFileSync, spawn } from 'node:child_process';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lspRequestBytes, lspNotificationBytes, lspAnswerOf, mavenEngineAnswerReading, MAVEN_VIEW_NAMES,CREATE_PROJECT_TITLE, WALKTHROUGH_STEP_TITLES, CREATE_PROJECT_FILE, mavenViewsReading, createProjectReading, welcomeOffersReading, removedNoneReading, launchArgumentsWithPlugins, javaProgramPath, pickerAnswerPath, viewWelcomeOffers, openLabelOf, acceptButtonLabelled, emptyFolder, mavenLoadsReading, mavenAsksPlan, mavenAnswerSettled } from './java-maven-reads.mjs';
import { serveReading, realServerSettings } from './java-real-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments, readDialogs, readDialogButtons, dialogAction, pathFieldIn, dialogClosed } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';

const SHOTS = '/tmp/28l-java-maven';
const FOLDER = join(SHOTS, 'maven-folder');
const NEW_FOLDER_PARENT = join(SHOTS, 'created');
const PROJECT_NAME = 'demo-maven';
// The fixed answers to the four prompts of the create command, in the order the prompts come (createProjectCommand.ts lines 33-39):
// group id, artifact id, version, Java version. The artifact id is the project's name; the new folder is <parent>/<artifact id>.
const CREATE_ANSWERS = ['org.example', PROJECT_NAME, '1.0.0', '21'];
// The serve file of the studio's live-serve job: the resident engine's address and key (the bridge's JAWATA_URL and JAWATA_KEY).
const SERVE_JSON = '/tmp/c4-live/serve.json';
const DEBUG_PORT = 9349;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, shellMs: 120000, startMs: 3000, settleMs: 800, paletteMs: 15000, pollMs: 500, docMs: 15000, dialogMs: 1500, portFreeMs: 30000, welcomeMs: 15000, loadsMs: 8000, engineAnswerMs: 60000, engineAskMs: 2000 };
// The built extension (the file the app loads: its openLabel of the create command) and the manifest of jawata-java (its empty-state texts).
const BUILT_EXTENSION = join(ROOT, 'plugins', 'jawata-java', 'extension', 'dist', 'extension.js');
const MANIFEST = join(ROOT, 'plugins', 'jawata-java', 'extension', 'package.json');
const PART_SELECTOR = '.theia-view-container-part-header';
const LIST_ROW_SELECTOR = '.quick-input-list .monaco-list-row';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function debugPortAnswers() {
  try {
    return (await fetch(`${DEBUG_URL}/json/version`)).ok;
  } catch {
    return false;
  }
}

/** A folder with pom.xml and a Hello.java, the Maven workspace of the first start. */
function mavenFolder() {
  mkdirSync(join(FOLDER, 'src', 'main', 'java'), { recursive: true });
  writeFileSync(join(FOLDER, CREATE_PROJECT_FILE), '<project><modelVersion>4.0.0</modelVersion><artifactId>demo</artifactId></project>\n');
  writeFileSync(join(FOLDER, 'src', 'main', 'java', 'Hello.java'), 'public class Hello {\n  public static void main(String[] args) {}\n}\n');
  return FOLDER;
}

/** The repository's plugins folder with jawata-java left out, copied for the removed run. */
function pluginsWithoutJava() {
  const target = join(SHOTS, 'plugins-without-java');
  rmSync(target, { recursive: true, force: true });
  cpSync(join(ROOT, 'plugins'), target, { recursive: true, filter: (source) => basename(source) !== 'jawata-java' });
  return target;
}

// The boxes of the elements of a selector and the mouse click at a box's centre (the Theia dialogs react to the mouse, as in java-check.mjs).
const boxesOf = (page, selector) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => {
  const b = e.getBoundingClientRect();
  return { text: (e.innerText || e.textContent || '').trim(), x: b.x, y: b.y, width: b.width, height: b.height };
}), selector);
const clickBox = (page, box) => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

/**
 * Answers the Open pop-up that the create command opens for its folder, the way java-check.mjs's openFileThroughPopUp drives it: the
 * location toggle is opened when the pop-up shows it, the path field is focused, the parent folder is typed (pickerAnswerPath), Enter
 * is pressed, then the accept button is clicked and the pop-up must close. A step that does not finish throws, naming it.
 */
async function openFolderInPopUp(page, parent) {
  const label = openLabelOf(readFileSync(BUILT_EXTENSION, 'utf8'));
  if (label === null) throw new Error(`no openLabel in the built extension file ${BUILT_EXTENSION}`);
  const waitStep = async (check, step) => {
    const until = Date.now() + WAIT.docMs;
    while (Date.now() < until) {
      if (await check()) return;
      await sleep(WAIT.settleMs);
    }
    throw new Error(`the folder pop-up step did not finish: ${step}`);
  };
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
  }, 'the folder pop-up path field');
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.type(pickerAnswerPath(parent, PROJECT_NAME));
  await sleep(WAIT.settleMs);
  await page.keyboard.press('Enter');
  await sleep(WAIT.dialogMs);
  let accept = null;
  await waitStep(async () => {
    accept = acceptButtonLabelled(await readDialogButtons(page), label);
    return accept !== null;
  }, `the accept button ${label} of the folder pop-up`);
  await page.mouse.click(accept.x, accept.y);
  await waitStep(async () => dialogClosed(await readDialogs(page)), 'the folder pop-up to close');
}

/**
 * The engine's answer to workspace/symbol for the created project: the engine bridge is started as java-real-check starts it (the serve
 * URL and key in its env, stdin and stdout pipes), sent initialize and initialized, then workspace/symbol with query App again (ids 2,
 * 3, ...) every WAIT.engineAskMs, until the latest answer holds the created project's App (mavenAnswerSettled) or mavenAsksPlan says
 * stop at WAIT.engineAnswerMs. The bridge's stderr is kept with the serve URL and key shown as <redacted>. The bridge is ended by its
 * child object. Returns { symbols, asks, waitedMs, bridgeStderr }; symbols is the latest answer's list, or undefined.
 */
async function engineSymbolsOf({ javaCommand, engineJar, serve }) {
  const bridge = spawn(javaCommand, ['-jar', engineJar, '--lsp'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, JAWATA_URL: serve.engineUrl, JAWATA_KEY: serve.engineToken },
  });
  const chunks = [];
  const errChunks = [];
  bridge.stdout.on('data', (chunk) => chunks.push(chunk));
  bridge.stderr.on('data', (chunk) => errChunks.push(chunk));
  bridge.stdin.on('error', () => {});
  bridge.stdin.write(lspRequestBytes(1, 'initialize', { processId: null, rootUri: pathToFileURL(`${NEW_FOLDER_PARENT}/${PROJECT_NAME}`).href, capabilities: {} }));
  bridge.stdin.write(lspNotificationBytes('initialized', {}));
  const started = Date.now();
  let asks = 0;
  let symbols;
  try {
    for (;;) {
      asks += 1;
      const askId = asks + 1;
      bridge.stdin.write(lspRequestBytes(askId, 'workspace/symbol', { query: 'App' }));
      const until = Date.now() + WAIT.engineAskMs;
      let answer = lspAnswerOf(Buffer.concat(chunks), askId);
      while (answer === undefined && Date.now() < until) {
        await sleep(WAIT.settleMs);
        answer = lspAnswerOf(Buffer.concat(chunks), askId);
      }
      if (answer !== undefined) symbols = answer;
      const plan = mavenAsksPlan({ elapsedMs: Date.now() - started, limitMs: WAIT.engineAnswerMs, intervalMs: WAIT.engineAskMs });
      if (mavenAnswerSettled({ symbols, projectName: PROJECT_NAME }) || !plan.ask) break;
      // One ask about every WAIT.engineAskMs, not a flood: an answer that came at once still waits before the next ask.
      await sleep(WAIT.engineAskMs);
    }
    const bridgeStderr = Buffer.concat(errChunks).toString('utf8')
      .split(serve.engineUrl).join('<redacted>')
      .split(serve.engineToken).join('<redacted>');
    return { symbols, asks, waitedMs: Date.now() - started, bridgeStderr };
  } finally {
    bridge.kill();
  }
}

/** The text of the Explorer parts and the page body of the window. */
async function partsOf(page) {
  return page.evaluate((selector) => [...document.querySelectorAll(selector)].map((e) => e.textContent.trim()), PART_SELECTOR);
}

async function bodyTextOf(page) {
  return page.evaluate(() => document.body.innerText);
}

/** The palette's rows for a query: F1, the query typed, the rows read; Escape closes the palette. */
async function paletteMatches(page, query) {
  await page.keyboard.press('F1');
  await sleep(WAIT.settleMs);
  await page.keyboard.type(query);
  await sleep(WAIT.settleMs);
  const rows = await page.evaluate((selector) => [...document.querySelectorAll(selector)].map((e) => e.textContent.trim()), LIST_ROW_SELECTOR);
  await page.keyboard.press('Escape');
  return rows;
}

/** The text of the window's page body, polled every WAIT.pollMs until it holds `text` or WAIT.welcomeMs has passed; returns the last read. */
async function waitForBody(page, text, timeoutMs) {
  const until = Date.now() + timeoutMs;
  let body = await bodyTextOf(page);
  while (!body.includes(text) && Date.now() < until) {
    await sleep(WAIT.pollMs);
    body = await bodyTextOf(page);
  }
  return body;
}

/** A screenshot of the window named for its point; a failure prints a line outside the READ lines and changes nothing else. */
async function picture(page, point) {
  const path = join(SHOTS, `java-maven-${point}.png`);
  try {
    await page.screenshot({ path });
    console.log(`PICTURE ${path}`);
  } catch (error) {
    console.log(`java-maven check: no picture for ${point}: ${error.message}`);
  }
}

/** One start of the app; the plugins folder of the run is set by its --plugins= argument (null keeps the repository's plugins). */
async function startApp({ folders, standIn, workspace, pluginsDir, engineJar, javaCommand, serve }) {
  const configDir = join(folders.home, '.theia');
  mkdirSync(configDir, { recursive: true });
  const settings = realServerSettings(engineJar, javaCommand, serve);
  writeFileSync(join(configDir, 'settings.json'), JSON.stringify(settings));
  const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir };
  const args = launchArgumentsWithPlugins(commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, workspace), pluginsDir);
  const logFd = openSync(join(SHOTS, `app-${basename(folders.home)}.log`), 'w');
  const child = spawn(ELECTRON, [...args, '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
  closeSync(logFd);
  let ended = null;
  child.on('exit', (exitCode, signal) => { ended = { code: exitCode, signal }; });
  const until = Date.now() + WAIT.debugPortMs;
  while (ended === null && !(await debugPortAnswers())) {
    if (Date.now() > until) throw new Error(`no debug port on ${DEBUG_URL} within ${WAIT.debugPortMs} ms`);
    await sleep(500);
  }
  return { child, ended: () => ended };
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  emptyFolder(NEW_FOLDER_PARENT, { rmSync, mkdirSync });
  const engineJar = process.env.JAWATA_ENGINE_JAR || '';
  if (!engineJar || !existsSync(engineJar)) {
    console.log(`READ java-maven-views: FAIL no engine jar at ${engineJar}`);
    return 2;
  }
  let puppeteer;
  try {
    puppeteer = await import('puppeteer-core');
  } catch {
    console.log('java-maven check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`java-maven check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  // The app's PATH is the stand-in folder alone, so the setting names the absolute java program this process finds.
  const javaCommand = javaProgramPath({ javaHome: process.env.JAVA_HOME, pathText: process.env.PATH, exists: existsSync });
  if (javaCommand === null) {
    console.log('READ java-maven-views: FAIL no java program found by JAVA_HOME or PATH');
    return 1;
  }
  // The resident engine comes first: a serve file that is missing or unreadable stops the check before any folder or app is made.
  if (!existsSync(SERVE_JSON)) {
    console.log(`FAIL java-maven-check: no running engine: ${SERVE_JSON} is missing`);
    return 2;
  }
  const serve = serveReading(readFileSync(SERVE_JSON, 'utf8'));
  if (!serve.ok) {
    console.log(`FAIL java-maven-check: no running engine: ${serve.why}`);
    return 2;
  }

  const lines = [];
  const say = (line) => {
    lines.push(line);
    console.log(line);
  };
  const folders = makeRunFolders('/tmp');
  const removedFolders = makeRunFolders('/tmp');
  const runs = [];
  try {
    const standIn = makeStandInPath(folders.home);
    assertNoRealAgent(standIn, standIn);
    emptyFolder(FOLDER, { rmSync, mkdirSync });
    const workspace = mavenFolder();

    // (1) the first start: the Maven folder; the two views, the create command, the welcome page.
    const first = await startApp({ folders, standIn, workspace, pluginsDir: null, engineJar, javaCommand, serve });
    runs.push(first);
    const puppeteerBrowser = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    const pages = await puppeteerBrowser.pages();
    const page = pages[0];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);
    say(mavenViewsReading({ parts: await partsOf(page) }));
    await picture(page, 'views');

    try {
      await page.keyboard.press('F1');
      await sleep(WAIT.settleMs);
      await page.keyboard.type(CREATE_PROJECT_TITLE);
      await page.keyboard.press('Enter');
      for (const answer of CREATE_ANSWERS) {
        await sleep(WAIT.settleMs);
        // The prompt box is prefilled with its default: the value is selected, then replaced by the answer.
        await page.keyboard.down('Control');
        await page.keyboard.press('a');
        await page.keyboard.up('Control');
        await page.keyboard.type(answer);
        await page.keyboard.press('Enter');
      }
      await sleep(WAIT.settleMs);
      await openFolderInPopUp(page, NEW_FOLDER_PARENT);
      await sleep(WAIT.paletteMs);
      const created = `${NEW_FOLDER_PARENT}/${PROJECT_NAME}`;
      const folderFiles = existsSync(created) ? [CREATE_PROJECT_FILE] : [];
      say(createProjectReading({ folderFiles, tabLabels: [], parts: await partsOf(page), projectName: PROJECT_NAME }));
    } catch (error) {
      say(`READ java-create-project: FAIL the create step could not be driven: ${error.message}`);
    }
    await picture(page, 'create-project');

    // The loads point: the bridge line of the resident engine, no toast on the page, no activation failure in this run's app log.
    await sleep(WAIT.loadsMs);
    const loadsList = execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' });
    const loadsPage = await bodyTextOf(page);
    const appLog = readFileSync(join(SHOTS, `app-${basename(folders.home)}.log`), 'utf8');
    say(mavenLoadsReading({ processList: loadsList, engineJar, pageText: loadsPage, appLog }));
    await picture(page, 'loads');

    // The engine's answer point: the engine names the created project in its workspace/symbol answer (the bridge started as java-real-check does).
    const engine = await engineSymbolsOf({ javaCommand, engineJar, serve });
    const engineSecrets = [serve.engineUrl, serve.engineToken];
    say(mavenEngineAnswerReading({
      symbols: engine.symbols,
      projectName: PROJECT_NAME,
      asks: engine.asks,
      waitedMs: engine.waitedMs,
      bridgeStderr: engine.bridgeStderr,
      secrets: engineSecrets,
    }));

    // The empty-state offers: each view part whose offer is not on the page yet is clicked (a collapsed part draws no offer); the page
    // is read again after each click until the offer shows. The offers are the manifest's viewsWelcome texts.
    const offers = viewWelcomeOffers(JSON.parse(readFileSync(MANIFEST, 'utf8')));
    let pageText = await bodyTextOf(page);
    for (const offer of offers) {
      if (pageText.includes(offer.text)) continue;
      await page.evaluate((selector, name) => {
        const part = [...document.querySelectorAll(selector)].find((e) => e.textContent.trim() === name);
        if (part) part.click();
      }, PART_SELECTOR, offer.view);
      pageText = await waitForBody(page, offer.text, WAIT.welcomeMs);
    }
    const verdict = welcomeOffersReading({ pageText, offers });
    say(verdict);
    if (verdict.includes(': FAIL ')) {
      const collapsed = pageText.replace(/\s+/g, ' ').trim().slice(0, 600).replaceAll(': FAIL ', ' FAIL ');
      console.log(`DIAG welcome-text: ${collapsed}`);
    }
    await picture(page, 'welcome-offers');
    await puppeteerBrowser.disconnect();

    // The first app is stopped before the second starts, so the second start's debug port is its own; the port must be free first.
    await stopApp(first.child, () => first.ended() !== null);
    runs.length = 0;
    const portUntil = Date.now() + WAIT.portFreeMs;
    while (await debugPortAnswers()) {
      if (Date.now() > portUntil) throw new Error(`the first app still answers ${DEBUG_URL} after ${WAIT.portFreeMs} ms`);
      await sleep(WAIT.pollMs);
    }

    // (2) the removed run: the second start with jawata-java left out of the plugins; no Maven view, no offer, no command.
    const pluginsDir = pluginsWithoutJava();
    const second = await startApp({ folders: removedFolders, standIn, workspace, pluginsDir, engineJar, javaCommand, serve });
    runs.push(second);
    const browser2 = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    const page2 = (await browser2.pages())[0];
    await page2.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);
    const parts2 = await partsOf(page2);
    const rows2 = await paletteMatches(page2, CREATE_PROJECT_TITLE);
    const commandMatches = rows2.filter((row) => row.includes(CREATE_PROJECT_TITLE));
    const removedLine = removedNoneReading({ parts: parts2, welcomeText: await bodyTextOf(page2), commandMatches });
    say(removedLine);
    if (removedLine.includes(': FAIL ')) {
      const diag = [...parts2.map((part) => `part ${part}`), ...rows2.map((row) => `row ${row}`)].slice(0, 10);
      for (const line of diag) console.log(`DIAG removed-parts: ${line.replaceAll(': FAIL ', ' FAIL ')}`);
    }
    await picture(page2, 'removed-none');
    await browser2.disconnect();

    return lines.some((line) => line.includes(': FAIL ')) ? 1 : 0;
  } catch (error) {
    say(`READ java-maven-views: FAIL could not read: ${error.message}`);
    return 1;
  } finally {
    for (const run of runs) {
      if (run.child !== undefined && run.child !== null) await stopApp(run.child, () => run.ended() !== null);
    }
    removeRunFolders(folders);
    removeRunFolders(removedFolders);
  }
}

process.exitCode = await main();
