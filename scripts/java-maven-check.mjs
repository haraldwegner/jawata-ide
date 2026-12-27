// The Maven window check (the window row java-maven, with a removed run as its second start): starts the built app with the real
// engine of JAWATA_ENGINE_JAR through the setting jawataJava.server, in a fresh HOME and profile under /tmp, with a Maven folder
// (pom.xml and src/main/java/Hello.java) as its workspace. It prints one READ line per point:
//  - READ java-maven-views: the Explorer parts hold the Java Projects view and the Maven view (mavenViewsReading);
//  - READ java-create-project: the palette command Create Java Project writes pom.xml into a new folder and the project name is shown
//    (createProjectReading); a step that cannot be driven prints FAIL with the step named, and not a NOT BUILT line;
//  - READ java-welcome-offers: the welcome page text holds both offers (welcomeOffersReading);
//  - READ java-removed-none: a second start with jawata-java left out of the plugins shows no Maven view, no offer and no palette
//    command (removedNoneReading).
// Exits 2 when the engine jar is missing or the app could not start, 1 on any FAIL, else 0.
// Written and syntax-checked, NOT run: the test manager runs it under the window lock.
//
// GUESSES (inferred, to be confirmed on the first run):
//  - the engine: the setting jawataJava.server = { command: 'java', args: ['-jar', <JAWATA_ENGINE_JAR>, '--lsp'] } is the form that
//    packages/vscode-java launch.ts (lines 28-38) reads; the key and its shape were not traced again in this hire.
//  - the create step: the palette (F1) with the query Create Java Project and Enter; then the four prompts of createJavaProject.ts
//    (lines 33-39) are answered with the fixed values below, each typed into the active box and confirmed with Enter, in this order.
//  - the folder picker of the create command: the in-app Open pop-up of java-check.mjs (openFileThroughPopUp) is assumed; the
//    path field is the first text box of the pop-up, typed and confirmed with Enter.
//  - the palette list of the removed run: the rows of `.quick-input-list .monaco-list-row`.
//  - the welcome page text: the text of the page body after the welcome tab is opened by the palette query Get Started.
//  - the parts: the view-part headers `.theia-view-container-part-header` (the selector of screens-check.mjs).
//  - the removed run's plugins: the repository's plugins folder copied to /tmp/28l-java-maven/plugins-without-java with the folder
//    jawata-java left out (fs.cpSync with a filter), and the window's --plugins=local-dir argument replaced by that copy.
import { spawn } from 'node:child_process';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAVEN_VIEW_NAMES, CREATE_PROJECT_TITLE, WALKTHROUGH_STEP_TITLES, CREATE_PROJECT_FILE, mavenViewsReading, createProjectReading, welcomeOffersReading, removedNoneReading } from './java-maven-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';

const SHOTS = '/tmp/28l-java-maven';
const FOLDER = join(SHOTS, 'maven-folder');
const NEW_FOLDER_PARENT = join(SHOTS, 'created');
const PROJECT_NAME = 'demo-maven';
// The fixed answers to the four prompts of the create command (createJavaProject.ts lines 33-39, in that order).
const CREATE_ANSWERS = [PROJECT_NAME, 'org.example', PROJECT_NAME, '1.0.0'];
const DEBUG_PORT = 9349;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, shellMs: 120000, startMs: 3000, settleMs: 800, paletteMs: 15000, pollMs: 500 };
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

/** One start of the app with the given plugin argument; the app is stopped in the finally of the caller. */
async function startApp({ folders, standIn, workspace, pluginsDir, engineJar, handoffDir }) {
  const configDir = join(folders.home, '.theia');
  mkdirSync(configDir, { recursive: true });
  const settings = { 'jawataJava.server': { command: 'java', args: ['-jar', engineJar, '--lsp'] } };
  writeFileSync(join(configDir, 'settings.json'), JSON.stringify(settings));
  const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir };
  const args = commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, workspace).map((arg) => (
    arg.startsWith('--plugins=') && pluginsDir !== null ? `--plugins=local-dir:${pluginsDir}` : arg
  ));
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
  return { child, ended: () => ended, handoffDir };
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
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
    const workspace = mavenFolder();

    // (1) the first start: the Maven folder; the two views, the create command, the welcome page.
    const first = await startApp({ folders, standIn, workspace, pluginsDir: null, engineJar, handoffDir: null });
    runs.push(first);
    const puppeteerBrowser = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    const pages = await puppeteerBrowser.pages();
    const page = pages[0];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);
    say(mavenViewsReading({ parts: await partsOf(page) }));

    try {
      await page.keyboard.press('F1');
      await sleep(WAIT.settleMs);
      await page.keyboard.type(CREATE_PROJECT_TITLE);
      await page.keyboard.press('Enter');
      for (const answer of CREATE_ANSWERS) {
        await sleep(WAIT.settleMs);
        await page.keyboard.type(answer);
        await page.keyboard.press('Enter');
      }
      await sleep(WAIT.paletteMs);
      const created = `${NEW_FOLDER_PARENT}/${PROJECT_NAME}`;
      const folderFiles = existsSync(created) ? [CREATE_PROJECT_FILE] : [];
      say(createProjectReading({ folderFiles, tabLabels: [], parts: await partsOf(page), projectName: PROJECT_NAME }));
    } catch (error) {
      say(`READ java-create-project: FAIL the create step could not be driven: ${error.message}`);
    }

    const welcomeText = await bodyTextOf(page);
    say(welcomeOffersReading({ welcomeText }));
    await puppeteerBrowser.disconnect();

    // (2) the removed run: the second start with jawata-java left out of the plugins; no Maven view, no offer, no command.
    const pluginsDir = pluginsWithoutJava();
    const second = await startApp({ folders: removedFolders, standIn, workspace, pluginsDir, engineJar, handoffDir: null });
    runs.push(second);
    const browser2 = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    const page2 = (await browser2.pages())[0];
    await page2.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);
    const commandMatches = (await paletteMatches(page2, CREATE_PROJECT_TITLE)).filter((row) => row.includes(CREATE_PROJECT_TITLE));
    say(removedNoneReading({ parts: await partsOf(page2), welcomeText: await bodyTextOf(page2), commandMatches }));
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
