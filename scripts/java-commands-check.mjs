// Usage: --only=<READ name>[,<READ name>...]   (names from ALL_READ_NAMES in java-commands-select.mjs; none runs everything)
// The Java command window check (the window row java-commands-check; the S10c fix round): starts the built app with the real engine of
// JAWATA_ENGINE_JAR (served by the address and key in /tmp/c4-live/serve.json, read through realServerSettings and never printed), in a
// fresh home and profile under /tmp/28l-java-commands-check, with a copy of the plugins folder in which plugins/jawata-java/extension is
// replaced by package.json, readme.md, snippets/ and dist/ of packages/vscode-java in JAWATA_CHAT_SOURCE (the shipped plugin lacks the
// S10c commands). It runs each Java command from the palette (or its real control) in the order of the brief, and prints for each
// point `PICTURE <path>` before its `READ java-cmd-<short>: ...` line (reportLine is the one helper that prints a READ line).
// Exit codes: 0 when every line is ok or NOT BUILT, 1 when any line is FAIL, 2 when the run could not start (the engine jar or the
// built extension is missing, the app did not start). Nothing printed carries the serve key, the token or the serve address.
// Written and syntax-checked, NOT run: the test manager runs it under the window lock.
//
// GUESSES (inferred, to confirm on the first window run):
//  - the palette titles: `jawata Java: <title>` in the command palette (F1), then Enter; the titles are the manifest's command titles.
//  - the plugins copy: cpSync of the repository's plugins folder to /tmp/28l-java-commands-check/plugins-copy, with the copy's extension
//    folder replaced by the four parts of packages/vscode-java; launchArgumentsWithPlugins passes that copy to the app.
//  - the built-extension check: the copy's package.json lists the twelve command ids and its dist/extension.js exists.
//  - clean-workspace: the language bridge is the `--lsp` child process; it is read through `ps` only and never signalled.
//  - list-source-paths: the list is asked of the engine through the check's own bridge (workspace/executeCommand jawata.project.listSourcePaths); the toast `the source paths are in the log` shows the command ran.
//  - engineSymbolsOf is a copy of java-maven-check.mjs's workspace/symbol read, with the constants it uses; it ends its bridge by
//    closing the bridge's stdin, never by a signal.
//  - the snippets prefix is read from snippets/java.json of the copy (the first prefix in that file).
//  - the debug port is a free port chosen at start and waited for up to 120000 ms (window-profile.mjs freePort and waitForDebugPort).
import { execFileSync, spawn } from 'node:child_process';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchArgumentsWithPlugins, lspRequestBytes, lspNotificationBytes, lspAnswerOf, mavenAsksPlan, mavenAnswerSettled, javaProgramPath, pickerAnswerPath, acceptButtonLabelled } from './java-maven-reads.mjs';
import { makeStandInPath, assertNoRealAgent } from './agent-path.mjs';
import { serveReading, realServerSettings } from './java-real-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments, readDialogs, readDialogButtons, dialogAction, pathFieldIn, dialogClosed } from './comments-reads.mjs';
import { makeRunFolders, removeRunFolders, stopApp, freePort, waitForDebugPort } from './window-profile.mjs';
import { appFailureBlock } from './window-reads.mjs';
import { pressChord } from './java-commands-keys.mjs';
import { serveGate, bridgeGate, startBridgeOf, serverFailureLines } from './java-commands-preflight.mjs';
import { waitForPaletteRow, clickRevealedNode } from './java-commands-window.mjs';
import { pollUntil, bridgePidsOf, pollPastedText } from './java-commands-wait.mjs';
import { POPUP_ACCEPT_LABEL, closePopUp } from './java-commands-popup.mjs';
import { fixturePom } from './java-commands-fixture.mjs';
import { waitForExtension } from './java-commands-ready.mjs';
import {
  toastReading, moduleInfoReading, pasteReading, snippetReading,
  runtimeReading, sourcePathsAnswerReading, symbolsReading, bridgeRestartReading, errorToastReading, waitForNewToast,
} from './java-commands-reads.mjs';
import { runDapChecks, writeDebugFiles } from './java-commands-dap.mjs';
import { dapPrerequisitesOf, parseOnly, prerequisitesOf } from './java-commands-select.mjs';
import { prepareFormatterFixture, runFormatterSetting } from './java-setting-formatter.mjs';
import { prepareAnnotationFixture, runAnnotationSetting } from './java-setting-annotation.mjs';
import { runRuntimesSetting } from './java-setting-runtimes.mjs';
import { copyPlugins, startupPathsMissing } from './java-commands-startup.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SHOTS = '/tmp/28l-java-commands-check';
const PROJECT = join(SHOTS, 'project');
const PROJECT2 = join(SHOTS, 'project2');
const PASTE_SRC = join(SHOTS, 'paste-src');
const EXTRA_LIBS = join(SHOTS, 'extra-libs');
const PLUGINS_COPY = '/tmp/28l-java-commands-check/plugins-copy';
const SERVE_JSON = '/tmp/c4-live/serve.json';
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const DEADLINE_MS = 900 * 1000;
const COMMAND_IDS = [
  'java.projectConfiguration.update', 'java.project.import.command', 'java.workspace.compile',
  'java.project.build', 'java.clean.workspace', 'java.runtimes.add',
  'java.project.updateSourceAttachment.command', 'java.project.addToSourcePath.command',
  'java.project.removeFromSourcePath.command', 'java.project.listSourcePaths.command',
  'java.project.createModuleInfo.command', 'java.action.filesExplorerPasteAction',
];
// The twelve palette titles, in the order of the brief, each with its command short.
const PALETTE = [
  ['update-project', 'Update Project Configuration'],
  ['compile', 'Compile Workspace'],
  ['build', 'Rebuild Projects'],
  ['add-runtime', 'Add a Java Runtime'],
  ['source-attach', 'Attach Source to a Library'],
  ['add-source-path', 'Add Folder to Java Source Path'],
  ['list-source-paths', 'List Java Source Paths'],
  ['remove-source-path', 'Remove Folder from Java Source Path'],
  ['create-module-info', 'Create module-info.java'],
  ['paste', 'Paste Files and Fix Package'],
  // Import last but one: the engine's load_project replaces the workspace's project, and clean-workspace restarts the server, which loads it again.
  ['import-project', 'Import Java Projects into Workspace'],
  ['clean-workspace', 'Clean the Java Workspace'],
];

// The constants engineSymbolsOf reads, with the values java-maven-check.mjs gives them.
const NEW_FOLDER_PARENT = SHOTS;
const PROJECT_NAME = 'project';
const WAIT = { engineAskMs: 2000, engineAnswerMs: 60000, settleMs: 800, dialogMs: 1500, docMs: 15000, pollMs: 500 };

/**
 * A copy of java-maven-check.mjs's engineSymbolsOf (its workspace/symbol read, starting at line 152 there), with the constants and
 * helpers it uses. It starts a language bridge, asks it for the workspace symbols, and answers the symbols and the redacted stderr.
 * It never prints the serve address or key. It ends the bridge by closing the bridge's stdin, never by a signal.
 */
async function engineSymbolsOf({ javaCommand, engineJar, serve, query }) {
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
      bridge.stdin.write(lspRequestBytes(askId, 'workspace/symbol', { query }));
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
    bridge.stdin.end();
  }
}

/**
 * Asks the engine for one command's answer through the check's own language bridge: workspace/executeCommand with the command and its one
 * argument. The bridge is started as engineSymbolsOf starts it; asks repeat about every WAIT.engineAskMs until an answer with ok true comes or
 * WAIT.engineAnswerMs has passed. Answers the last answer that came (undefined when none did). It ends the bridge by closing its stdin, never
 * by a signal, and prints nothing: its stderr is only drained.
 */
async function engineCommandAnswerOf({ javaCommand, engineJar, serve, command, argument }) {
  const bridge = spawn(javaCommand, ['-jar', engineJar, '--lsp'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, JAWATA_URL: serve.engineUrl, JAWATA_KEY: serve.engineToken },
  });
  const chunks = [];
  bridge.stdout.on('data', (chunk) => chunks.push(chunk));
  bridge.stderr.on('data', () => {});
  bridge.stdin.on('error', () => {});
  bridge.stdin.write(lspRequestBytes(1, 'initialize', { processId: null, rootUri: pathToFileURL(`${NEW_FOLDER_PARENT}/${PROJECT_NAME}`).href, capabilities: {} }));
  bridge.stdin.write(lspNotificationBytes('initialized', {}));
  const started = Date.now();
  let asks = 0;
  let answer;
  try {
    for (;;) {
      asks += 1;
      const askId = asks + 1;
      bridge.stdin.write(lspRequestBytes(askId, 'workspace/executeCommand', { command, arguments: [argument] }));
      const until = Date.now() + WAIT.engineAskMs;
      let found = lspAnswerOf(Buffer.concat(chunks), askId);
      while (found === undefined && Date.now() < until) {
        await sleep(WAIT.settleMs);
        found = lspAnswerOf(Buffer.concat(chunks), askId);
      }
      if (found !== undefined) answer = found;
      if ((answer !== undefined && answer.ok === true) || Date.now() - started >= WAIT.engineAnswerMs) break;
      // One ask about every WAIT.engineAskMs, not a flood.
      await sleep(WAIT.engineAskMs);
    }
    return { answer, asks, waitedMs: Date.now() - started };
  } finally {
    bridge.stdin.end();
  }
}

/**
 * The pids of the language bridges under the app's process tree: descendants of the app's pid whose command line holds
 * --lsp and the engine jar path. The bridge may be a grandchild, as when the plugin host starts it. Read through ps only; nothing is signalled.
 */
function bridgePids(appPid, engineJar) {
  const listing = execFileSync('ps', ['-eo', 'pid=,ppid=,args='], { encoding: 'utf8' });
  return bridgePidsOf({ listing, rootPid: appPid, engineJar });
}

/**
 * A copy of java-maven-check.mjs's openFolderInPopUp (its Open pop-up answer, line 104 there). It answers the in-app Open pop-up:
 * the location toggle is opened when shown, the path field is focused, the path is typed (pickerAnswerPath), Enter is pressed,
 * then the accept button of the label given (Theia's own `Open`) is clicked and the pop-up must close. A file dialog takes a
 * file path the same way. A step that does not finish throws, naming it.
 */
async function answerFolderPopUp(page, parent, label) {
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
 * Answers the folder pop-up with the accept label of its dialog: Theia's own `Open` unless a command passes an openLabel. A step
 * that does not finish closes the pop-up with Escape (closePopUp) before the error is thrown, so one failure never leaves the
 * palette covered for the next command.
 */
async function openFolderInPopUp(page, parent, label = POPUP_ACCEPT_LABEL) {
  try {
    await answerFolderPopUp(page, parent, label);
  } catch (error) {
    await closePopUp({ page, readDialogs, dialogClosed, sleep, settleMs: WAIT.settleMs, attempts: 5 });
    throw error;
  }
}

/** Waits up to ms for a file on disk; returns its text, or '' when it never appears. */
async function pollFile(path, ms) {
  const until = Date.now() + ms;
  while (!existsSync(path) && Date.now() < until) await sleep(WAIT.pollMs);
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

/**
 * Writes a library jar and its sources jar into EXTRA_LIBS with the javac and jar of the JDK next to javaCommand.
 * Answers false when either tool is missing there, true when both jars are written.
 */
function makeExtraJars(javaCommand) {
  const binFolder = dirname(realpathSync(javaCommand));
  const jar = join(binFolder, 'jar');
  const javac = join(binFolder, 'javac');
  if (!existsSync(jar) || !existsSync(javac)) return false;
  const src = join(EXTRA_LIBS, 'src');
  const out = join(EXTRA_LIBS, 'classes');
  mkdirSync(src, { recursive: true });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(src, 'Lib.java'), 'package extra.lib;\npublic class Lib {}\n');
  execFileSync(javac, ['-d', out, join(src, 'Lib.java')]);
  execFileSync(jar, ['cf', join(EXTRA_LIBS, 'lib.jar'), '-C', out, '.']);
  execFileSync(jar, ['cf', join(EXTRA_LIBS, 'lib-sources.jar'), '-C', src, 'Lib.java']);
  return true;
}

/**
 * Clicks the explorer row whose exact text is name (the Theia tree row). Throws naming the step when no row has the text.
 * GUESS: the row is a `.theia-TreeNode` element; confirm on the first window run.
 */
async function clickExplorerNode(page, name) {
  await clickRevealedNode({ page, name, sleep, settleMs: WAIT.settleMs });
}

// The --only selection is read before anything starts: a refused argument ends the run with exit 2.
const parsed = parseOnly(process.argv.slice(2));
if (!parsed.ok) {
  console.log(`FAIL java-commands-check: ${parsed.message}`);
  process.exit(2);
}
const SELECTED = parsed.selected;
const wanted = (name) => SELECTED === null || SELECTED.includes(name);
const dapOnly = SELECTED === null ? null : SELECTED.filter((name) => name.startsWith('java-dap-')).map((name) => name.slice('java-dap-'.length));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Prints a line through the one helper: the picture of the point is taken and printed first, then the READ line. */
async function reportLine(page, point, line) {
  try {
    const path = join(SHOTS, `${point}.png`);
    await page.screenshot({ path });
    console.log(`PICTURE ${path}`);
  } catch (error) {
    console.log(`java-commands-check: no picture for ${point}: ${error.message}`);
  }
  console.log(line);
}

/** Checks the copied plugin: the twelve command ids are in its package.json and dist/extension.js exists; else null with the cause. */
function missingFromCopy() {
  const manifestText = readFileSync(join(PLUGINS_COPY, 'jawata-java', 'extension', 'package.json'), 'utf8');
  const missing = COMMAND_IDS.filter((id) => !manifestText.includes(id));
  if (!existsSync(join(PLUGINS_COPY, 'jawata-java', 'extension', 'dist', 'extension.js'))) missing.push('dist/extension.js');
  return missing;
}

// The copy of the plugins folder and the check of its source paths are in java-commands-startup.mjs (a module a test can import).

/** Fresh fixture folders under SHOTS: the Maven project, the second project, the paste source and the extra library folder. */
function freshFixtures(javaCommand) {
  rmSync(PROJECT, { recursive: true, force: true });
  rmSync(PROJECT2, { recursive: true, force: true });
  rmSync(PASTE_SRC, { recursive: true, force: true });
  rmSync(EXTRA_LIBS, { recursive: true, force: true });
  mkdirSync(join(PROJECT, 'src', 'main', 'java', 'demo', 'a'), { recursive: true });
  mkdirSync(join(PROJECT, 'src', 'main', 'java', 'demo', 'b'), { recursive: true });
  mkdirSync(join(PROJECT2, 'src', 'main', 'java', 'demo', 'c'), { recursive: true });
  mkdirSync(PASTE_SRC, { recursive: true });
  mkdirSync(EXTRA_LIBS, { recursive: true });
  writeFileSync(join(PROJECT, 'pom.xml'), fixturePom('demo'));
  writeFileSync(join(PROJECT2, 'pom.xml'), fixturePom('demo2'));
  writeFileSync(join(PROJECT, 'src', 'main', 'java', 'demo', 'a', 'Hello.java'),
    'package demo.a;\npublic class Hello {\n  public static void main(String[] args) {}\n}\n');
  writeFileSync(join(PROJECT, 'src', 'main', 'java', 'demo', 'b', 'Other.java'), 'package demo.b;\npublic class Other {}\n');
  writeFileSync(join(PROJECT2, 'src', 'main', 'java', 'demo', 'c', 'Third.java'), 'package demo.c;\npublic class Third {}\n');
  writeFileSync(join(PASTE_SRC, 'Pasted.java'), 'package wrong.place;\npublic class Pasted {}\n');
  mkdirSync(join(PROJECT, 'demo-paste-src'), { recursive: true });
  cpSync(join(PASTE_SRC, 'Pasted.java'), join(PROJECT, 'demo-paste-src', 'Pasted.java'));
  const settingsFolder = join(SHOTS, 'settings');
  rmSync(settingsFolder, { recursive: true, force: true });
  mkdirSync(settingsFolder, { recursive: true });
  if (wanted('java-setting-formatter-profile')) {
    prepareFormatterFixture({ projectFolder: PROJECT, scratchFolder: settingsFolder, javaCommand });
  }
  if (wanted('java-setting-annotation-processing')) {
    prepareAnnotationFixture({ projectFolder: PROJECT, scratchFolder: settingsFolder, javaCommand });
  }
}

/**
 * Saves every open editor with the palette command File: Save All (F1, the title, Enter), then waits for the save to land. The package-line
 * fix the paste makes is an unsaved editor change until this runs (run 9e). Real input only; no posted call.
 */
async function saveAllEditors(page) {
  await page.keyboard.press('F1');
  await sleep(500);
  await page.keyboard.type('File: Save All');
  await page.keyboard.press('Enter');
  await sleep(WAIT.settleMs + 1500);
}

/** Runs one palette command: F1, the title with its prefix, Enter. Real input only; no posted call. */
async function runPalette(page, title) {
  await page.keyboard.press('F1');
  await sleep(500);
  await page.keyboard.type(`jawata Java: ${title}`);
  const notListed = await waitForPaletteRow({ page, typed: `jawata Java: ${title}`, sleep, pollMs: WAIT.pollMs, limitMs: WAIT.docMs });
  if (notListed !== null) {
    await page.keyboard.press('Escape');
    throw new Error(notListed);
  }
  await page.keyboard.press('Enter');
  await sleep(1500);
}

/** The app's settings file of this run folder, read as text; used by the add-runtime reading. */
function settingsTextOf(homeFolder) {
  return readFileSync(join(homeFolder, '.theia', 'settings.json'), 'utf8');
}

/** Runs the twelve palette commands and the snippets check, one line each; a throw prints its FAIL line and the next is tried. */
async function runCommands(page, folders, say, ctx) {
  const started = Date.now();
  const result = [];
  // the prerequisites driven so far in this call: two readings that need one drive it once
  const driven = new Set();
  for (const [short, title] of PALETTE) {
    if (!wanted(`java-cmd-${short}`)) continue;
    if (Date.now() - started > DEADLINE_MS) {
      await reportLine(page, short, `FAIL ${short}: not reached before the 900 s limit`);
      result.push(false);
      continue;
    }
    // a reading that needs another (list-source-paths needs add-source-path) drives that one first, silently: it prints its own line only when it is wanted
    for (const prerequisite of prerequisitesOf(short, SELECTED)) {
      if (driven.has(prerequisite)) continue;
      driven.add(prerequisite);
      const entry = PALETTE.find(([name]) => name === prerequisite);
      try {
        await effectReadingOf({ short: prerequisite, title: entry?.[1], page, folders, ctx });
      } catch {
        // the step goes on: the prerequisite printed nothing and its failure is the step's to report
      }
    }
    try {
      const line = await effectReadingOf({ short, title, page, folders, ctx });
      await reportLine(page, short, line);
      result.push(!/(^|: )FAIL/.test(line));
    } catch (error) {
      const text = String(error.message ?? error).slice(0, 160);
      await reportLine(page, short, `FAIL ${short}: ${text}`);
      result.push(false);
    }
  }
  // the java-dap-* readings need add-source-path loaded first: driven silently, once, before the run's readings end
  for (const prerequisite of dapPrerequisitesOf(SELECTED)) {
    if (driven.has(prerequisite)) continue;
    driven.add(prerequisite);
    const entry = PALETTE.find(([name]) => name === prerequisite);
    try {
      await effectReadingOf({ short: prerequisite, title: entry?.[1], page, folders, ctx });
    } catch {
      // the debugger readings go on: a missing session is theirs to report
    }
  }
  return result;
}

/** The name the runtimes.ts rules give a JDK folder: JavaSE-<major>, or JavaSE-1.<minor> for a 1.x version. */
function runtimeNameOf(jdkHome) {
  const release = readFileSync(join(jdkHome, 'release'), 'utf8');
  const match = /^JAVA_VERSION="([^"]+)"/m.exec(release);
  if (match === null) throw new Error(`no JAVA_VERSION line in ${join(jdkHome, 'release')}`);
  const version = match[1];
  const parts = version.split('.');
  return version.startsWith('1.') ? `JavaSE-1.${parts[1]}` : `JavaSE-${parts[0]}`;
}

/**
 * The one effect reading of one palette command, after it runs: the engine's answer, the page's error, the bridge pids, the toast,
 * the pop-up answers, the files on disk or the settings file. Returns one READ line (or a FAIL line for a step that cannot be driven).
 */
async function effectReadingOf({ short, title, page, folders, ctx }) {
  if (short === 'update-project') {
    await runPalette(page, title);
    const { symbols, waitedMs } = await engineSymbolsOf({ javaCommand: ctx.javaCommand, engineJar: ctx.engineJar, serve: ctx.serve, query: 'Added' });
    return symbolsReading({ short, symbols, className: 'Added', why: `workspace/symbol after the command, waited ${waitedMs} ms` });
  }
  if (short === 'import-project') {
    await runPalette(page, title);
    await openFolderInPopUp(page, PROJECT2);
    const { symbols, waitedMs } = await engineSymbolsOf({ javaCommand: ctx.javaCommand, engineJar: ctx.engineJar, serve: ctx.serve, query: 'Third' });
    return symbolsReading({ short, symbols, className: 'Third', why: `workspace/symbol after the pop-up, waited ${waitedMs} ms` });
  }
  if (short === 'compile' || short === 'build') {
    await runPalette(page, title);
    const bodyText = await page.evaluate(() => document.body.innerText);
    const commandId = short === 'compile' ? 'java.workspace.compile' : 'java.project.build';
    return errorToastReading({ short, bodyText, commandId });
  }
  if (short === 'clean-workspace') {
    const before = bridgePids(ctx.appPid, ctx.engineJar);
    await runPalette(page, title);
    // The new bridge takes a moment after the command: the pids are polled until one is new.
    const polled = await pollUntil({
      read: async () => bridgePids(ctx.appPid, ctx.engineJar),
      accept: (pids) => pids.some((pid) => !before.includes(pid)),
      sleep,
      pollMs: WAIT.pollMs,
      limitMs: WAIT.docMs,
    });
    return bridgeRestartReading({ short, before, after: polled.value });
  }
  if (short === 'add-runtime') {
    const jdkHome = dirname(dirname(realpathSync(ctx.javaCommand)));
    const name = runtimeNameOf(jdkHome);
    await runPalette(page, title);
    await openFolderInPopUp(page, jdkHome);
    // The entry is written after the pop-up closes: the settings text is polled until the runtime reading is ok.
    const polled = await pollUntil({
      read: async () => settingsTextOf(folders.home),
      accept: (text) => {
        try {
          return runtimeReading({ settingsText: text, name, path: jdkHome }).includes(': ok');
        } catch {
          return false;
        }
      },
      sleep,
      pollMs: WAIT.pollMs,
      limitMs: WAIT.docMs,
    });
    return runtimeReading({ settingsText: polled.value, name, path: jdkHome });
  }
  if (short === 'source-attach') {
    if (!makeExtraJars(ctx.javaCommand)) return `FAIL source-attach: no jar tool next to ${ctx.javaCommand}`;
    const before = await page.evaluate(() => document.body.innerText);
    await runPalette(page, title);
    await openFolderInPopUp(page, join(EXTRA_LIBS, 'lib.jar'));
    await openFolderInPopUp(page, join(EXTRA_LIBS, 'lib-sources.jar'));
    const toast = await waitForNewToast({ read: () => page.evaluate(() => document.body.innerText), before, sleep, pollMs: WAIT.pollMs, limitMs: WAIT.docMs });
    return toastReading({ short, page: toast });
  }
  if (short === 'add-source-path' || short === 'remove-source-path') {
    const folder = join(PROJECT, 'src', 'extra', 'java');
    mkdirSync(folder, { recursive: true });
    const before = await page.evaluate(() => document.body.innerText);
    await runPalette(page, title);
    await openFolderInPopUp(page, folder);
    const toast = await waitForNewToast({ read: () => page.evaluate(() => document.body.innerText), before, sleep, pollMs: WAIT.pollMs, limitMs: WAIT.docMs });
    return toastReading({ short, page: toast });
  }
  if (short === 'list-source-paths') {
    const before = await page.evaluate(() => document.body.innerText);
    await runPalette(page, title);
    const toast = await waitForNewToast({ read: () => page.evaluate(() => document.body.innerText), before, sleep, pollMs: WAIT.pollMs, limitMs: WAIT.docMs });
    const toastLine = toastReading({ short, page: toast });
    if (!toastLine.includes(': ok')) return toastLine;
    const folder = join(PROJECT, 'src', 'extra', 'java');
    const { answer } = await engineCommandAnswerOf({ javaCommand: ctx.javaCommand, engineJar: ctx.engineJar, serve: ctx.serve, command: 'jawata.project.listSourcePaths', argument: { projectPath: PROJECT } });
    return sourcePathsAnswerReading({ answer, folder, projectRoot: PROJECT });
  }
  if (short === 'create-module-info') {
    await runPalette(page, title);
    const modulePath = join(PROJECT, 'src', 'main', 'java', 'module-info.java');
    const moduleText = await pollFile(modulePath, 15000);
    const files = existsSync(modulePath) ? ['module-info.java'] : [];
    return moduleInfoReading({ files, moduleText });
  }
  if (short === 'paste') {
    // One paste only, the palette command's; the file read is the one that paste made.
    const copied = join(PROJECT, 'demo-paste-src', 'Pasted.java');
    const before = readFileSync(copied, 'utf8');
    await clickExplorerNode(page, 'Pasted.java');
    await pressChord(page, 'Control+C');
    await sleep(WAIT.settleMs);
    await clickExplorerNode(page, 'b');
    const bFolder = join(PROJECT, 'src', 'main', 'java', 'demo', 'b');
    const javaBefore = readdirSync(bFolder).filter(name => name.endsWith('.java'));
    await runPalette(page, title);
    // The text is polled until it holds the package line, so a file listed before the fix of its package line is on disk is not read too early (run 9d).
    const after = await pollPastedText({
      listNew: async () => readdirSync(bFolder).filter(name => name.endsWith('.java') && !javaBefore.includes(name)),
      readText: async (name) => {
        const path = join(bFolder, name);
        const text = readFileSync(path, 'utf8');
        if (text.includes('package demo.b;')) { return text; }
        await saveAllEditors(page);
        return readFileSync(path, 'utf8');
      },
      targetPackage: 'demo.b',
      sleep,
      pollMs: WAIT.pollMs,
      limitMs: WAIT.docMs,
    });
    return pasteReading({ before, after, targetPackage: 'demo.b' });
  }
  throw new Error(`no effect reading for ${short}`);
}

/** The snippets check: open Hello.java, type the prefix from snippets/java.json of the copy, read the suggest widget. */
async function snippetsCheck(page, folders) {
  const snippetsPath = join(PLUGINS_COPY, 'jawata-java', 'extension', 'snippets', 'java.json');
  let prefix = null;
  let snippets = {};
  try {
    snippets = JSON.parse(readFileSync(snippetsPath, 'utf8'));
    const first = Object.values(snippets)[0];
    prefix = Array.isArray(first?.prefix) ? first.prefix[0] : first?.prefix;
  } catch (error) {
    await reportLine(page, 'snippets', `FAIL snippets: ${String(error.message).slice(0, 160)}`);
    return false;
  }
  await pressChord(page, 'Control+P');
  await sleep(500);
  await page.keyboard.type('Hello.java');
  await sleep(500);
  await page.keyboard.press('Enter');
  await sleep(1500);
  // The cursor goes to a new empty line inside the class body: line 3 of Hello.java, its end, then Enter.
  await page.keyboard.down('Control');
  await page.keyboard.press('Home');
  await page.keyboard.up('Control');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type(String(prefix ?? ''));
  await pressChord(page, 'Control+Space');
  // The widget first shows Loading...: it is polled until it holds its items.
  const polled = await pollUntil({
    read: () => page.evaluate(() => document.querySelector('.suggest-widget')?.innerText ?? ''),
    accept: (text) => text !== '' && !text.includes('Loading...'),
    sleep,
    pollMs: WAIT.pollMs,
    limitMs: WAIT.docMs,
  });
  const line = snippetReading({ snippets, typed: prefix, widgetTexts: [polled.value] });
  await reportLine(page, 'snippets', line);
  return !line.startsWith('FAIL');
}

/** Starts the built app with the plugins copy and the engine's setting; returns the started app and its child. */
async function startApp({ folders, standIn, engineJar, javaCommand, serve, workspace }) {
  const configDir = join(folders.home, '.theia');
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(configDir, 'settings.json'), JSON.stringify(realServerSettings(engineJar, javaCommand, serve)), { mode: 0o600 });
  const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir };
  const port = await freePort();
  const args = launchArgumentsWithPlugins(commentsLaunchArguments(ROOT, port, folders.profile, workspace), PLUGINS_COPY);
  const logPath = join(SHOTS, `app-${basename(folders.home)}.log`);
  const logFd = openSync(logPath, 'w');
  const child = spawn(ELECTRON, [...args, '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
  closeSync(logFd);
  return { child, url: `http://127.0.0.1:${port}`, logPath };
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const chatSource = process.env.JAWATA_CHAT_SOURCE || '/tmp/28l-chat-merge';
  const engineJar = process.env.JAWATA_ENGINE_JAR || '';
  if (!engineJar || !existsSync(engineJar)) {
    console.log(`FAIL java-commands-check: no engine jar at ${engineJar}`);
    return 2;
  }
  const absent = startupPathsMissing({ root: ROOT, chatSource });
  if (absent.length > 0) {
    console.log(`FAIL java-commands-check: cannot start, missing: ${absent.join(', ')}`);
    return 2;
  }
  copyPlugins({ root: ROOT, chatSource, pluginsCopy: PLUGINS_COPY });
  const missing = missingFromCopy();
  if (missing.length > 0) {
    console.log(`FAIL java-commands-check: the built extension lacks ${missing.join(', ')}: run package-build for packages/vscode-java in /tmp/28l-chat-merge first`);
    process.exit(2);
  }
  const javaCommand = javaProgramPath({ javaHome: process.env.JAVA_HOME, pathText: process.env.PATH, exists: existsSync });
  if (javaCommand === null) {
    console.log('FAIL java-commands-check: no java program: JAVA_HOME and PATH name none');
    return 2;
  }
  const serveExists = existsSync(SERVE_JSON);
  const served = serveGate({ exists: serveExists, mtimeMs: serveExists ? statSync(SERVE_JSON).mtimeMs : 0, nowMs: Date.now(), text: serveExists ? readFileSync(SERVE_JSON, 'utf8') : '' });
  if (!served.ok) {
    console.log(served.line);
    return 2;
  }
  const serve = serveReading(readFileSync(SERVE_JSON, 'utf8'));
  const bridge = await bridgeGate({ startBridge: () => startBridgeOf({ spawn, javaCommand, engineJar, serve }), waitMs: 6000, sleep, secrets: [serve.engineUrl, serve.engineToken] });
  if (!bridge.ok) {
    console.log(bridge.line);
    return 2;
  }
  freshFixtures(javaCommand);
  if (dapOnly === null || ['pause', 'restart', 'function-breakpoints', 'terminate'].some((name) => dapOnly.includes(name))) {
    writeDebugFiles({ projectFolder: PROJECT, flagPath: join(SHOTS, 'dap-target', 'flag') });
  }
  // The engine reads library entries of the raw classpath from the project's .classpath (kind lib) when the project is loaded,
  // so the jar and the file exist before the app starts.
  if (makeExtraJars(javaCommand)) {
    writeFileSync(join(PROJECT, '.classpath'), [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<classpath>',
      `<classpathentry kind="lib" path="${join(EXTRA_LIBS, 'lib.jar')}"/>`,
      '</classpath>',
    ].join('\n') + '\n');
  }
  let puppeteer;
  try {
    puppeteer = await import('puppeteer-core');
  } catch {
    console.log('java-commands-check: puppeteer-core cannot be imported');
    return 2;
  }
  const folders = makeRunFolders(SHOTS);
  const say = (line) => console.log(line);
  let app = null;
  let failures = 0;
  try {
    const standIn = makeStandInPath(folders.home);
    assertNoRealAgent(standIn, standIn);
    app = await startApp({ folders, standIn, engineJar, javaCommand, serve, workspace: PROJECT });
    const started = await waitForDebugPort({ url: app.url, hasEnded: () => app.child.exitCode !== null || app.child.signalCode !== null, timeoutMs: 120000, pollMs: 500 });
    if (!started.ok) {
      console.log(`FAIL java-commands-check: the app did not open its debug port (${started.reason})`);
      for (const line of appFailureBlock(app.child.exitCode, app.child.signalCode, readFileSync(app.logPath, 'utf8'))) console.log(line);
      return 2;
    }
    writeFileSync(join(PROJECT, 'src', 'main', 'java', 'demo', 'a', 'Added.java'), 'package demo.a;\npublic class Added {}\n');
    const browser = await puppeteer.default.connect({ browserURL: app.url, defaultViewport: null });
    const pages = await browser.pages();
    const page = pages[0];
    await sleep(3000);
    await waitForExtension({ page, sleep, waitMs: 120000, pollMs: 2000 });
    const ctx = { engineJar, javaCommand, serve, appPid: app.child.pid };
    const ok = await runCommands(page, folders, say, ctx);
    failures += ok.filter((value) => !value).length;
    if (wanted('java-cmd-snippets')) {
      try {
        if (!(await snippetsCheck(page, folders))) failures += 1;
      } catch (error) {
        console.log(`READ java-cmd-snippets: FAIL ${String(error.message ?? error).slice(0, 160)}`);
        failures += 1;
      }
    }
    // The picture the debugger checks take: page and point, the picture printed as PICTURE <path> before the READ line.
    const picture = async (page, point) => {
      const path = join(SHOTS, `${point}.png`);
      await page.screenshot({ path });
      console.log(`PICTURE ${path}`);
    };
    // The formatter and runtimes settings run before the debugger part; the annotation setting runs after it (see below).
    const settingsContext = { page, say, picture, sleep, wait: { settleMs: WAIT.settleMs, pollMs: WAIT.pollMs, docMs: WAIT.docMs }, projectFolder: PROJECT, javaCommand, shotsFolder: SHOTS, homeFolder: folders.home, scratchFolder: join(SHOTS, 'settings'), openFolder: (page, folder) => openFolderInPopUp(page, folder), pressChord };
    if (wanted('java-setting-formatter-profile')) {
      try {
        if (!(await runFormatterSetting(settingsContext))) failures += 1;
      } catch (error) {
        console.log(`READ java-setting-formatter-profile: FAIL ${String(error.message ?? error).slice(0, 160)}`);
        failures += 1;
      }
    }
    if (wanted('java-setting-runtimes')) {
      try {
        if (!(await runRuntimesSetting(settingsContext))) failures += 1;
      } catch (error) {
        console.log(`READ java-setting-runtimes: FAIL ${String(error.message ?? error).slice(0, 160)}`);
        failures += 1;
      }
    }
    const dapCalls = dapOnly === null || dapOnly.length > 0;
    if (dapCalls) await runDapChecks({ page, say, picture, sleep, wait: { settleMs: WAIT.settleMs, pollMs: WAIT.pollMs, docMs: WAIT.docMs }, projectFolder: PROJECT, javaCommand, shotsFolder: SHOTS, only: dapOnly }).catch((error) => {
      failures += 1;
      console.log(`FAIL java-dap: ${String(error.message ?? error).slice(0, 160)}`);
    });
    // The annotation setting runs after the debugger part: its import replaces the project the debugger launches from.
    if (wanted('java-setting-annotation-processing')) {
      try {
        if (!(await runAnnotationSetting(settingsContext))) failures += 1;
      } catch (error) {
        console.log(`READ java-setting-annotation-processing: FAIL ${String(error.message ?? error).slice(0, 160)}`);
        failures += 1;
      }
    }
  } catch (error) {
    console.log(`FAIL java-commands-check: ${String(error.message ?? error).slice(0, 160)}`);
    failures += 1;
  } finally {
    if (app && failures > 0) {
      try {
        const secrets = [serve.engineUrl, serve.engineToken];
        for (const line of serverFailureLines(readFileSync(app.logPath, 'utf8'), secrets)) console.log(line);
      } catch {
        console.log('java-commands-check: the app log could not be read for the server lines');
      }
    }
    if (app) await stopApp(app.child);
    removeRunFolders(folders);
  }
  return failures > 0 ? 1 : 0;
}

main().then((code) => { process.exitCode = code; });
