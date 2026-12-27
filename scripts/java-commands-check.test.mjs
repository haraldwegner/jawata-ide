// Text tests for scripts/java-commands-check.mjs: they read the driver's file text, they do not run it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = readFileSync(join(here, 'java-commands-check.mjs'), 'utf8');

const SHORTS = [
  'update-project', 'import-project', 'compile', 'build', 'clean-workspace', 'add-runtime',
  'source-attach', 'add-source-path', 'remove-source-path', 'list-source-paths',
  'create-module-info', 'paste', 'snippets',
];

const TITLES = [
  'Update Project Configuration', 'Import Java Projects into Workspace', 'Compile Workspace',
  'Rebuild Projects', 'Clean the Java Workspace', 'Add a Java Runtime', 'Attach Source to a Library',
  'Add Folder to Java Source Path', 'Remove Folder from Java Source Path', 'List Java Source Paths',
  'Create module-info.java', 'Paste Files and Fix Package',
];

const COMMAND_IDS = [
  'java.projectConfiguration.update', 'java.project.import.command', 'java.workspace.compile',
  'java.project.build', 'java.clean.workspace', 'java.runtimes.add',
  'java.project.updateSourceAttachment.command', 'java.project.addToSourcePath.command',
  'java.project.removeFromSourcePath.command', 'java.project.listSourcePaths.command',
  'java.project.createModuleInfo.command', 'java.action.filesExplorerPasteAction',
];

test('the driver imports the reads module and the dap module and calls runDapChecks with the six-name context', () => {
  assert.match(SOURCE, /from '\.\/java-commands-reads\.mjs'/);
  assert.match(SOURCE, /from '\.\/java-commands-dap\.mjs'/);
  assert.match(SOURCE, /await runDapChecks\(\{(?:[^{}]|\{[^{}]*\})*\bpage\b(?:[^{}]|\{[^{}]*\})*\}\)/s);
  for (const name of ['page', 'say', 'picture', 'sleep', 'wait', 'projectFolder', 'javaCommand', 'shotsFolder']) {
    assert.match(SOURCE, new RegExp(`\\b${name}\\b`), `runDapChecks context names ${name}`);
  }
  assert.match(SOURCE, /FAIL java-dap: /, 'a throw in runDapChecks prints the java-dap FAIL line');
});

test('the driver opens the palette with F1 and presses Enter with real input', () => {
  assert.match(SOURCE, /'F1'/);
  assert.match(SOURCE, /'Enter'/);
});

test('the driver names each of the thirteen command shorts', () => {
  for (const short of SHORTS) {
    assert.ok(SOURCE.includes(`'${short}'`) || SOURCE.includes(`java-cmd-${short}`) || SOURCE.includes(`${short}:`),
      `short ${short} appears in the driver`);
  }
});

test('the driver names each of the twelve palette titles', () => {
  for (const title of TITLES) {
    assert.ok(SOURCE.includes(title), `title "${title}" appears in the driver`);
  }
});

test('the driver copies the extension into a plugins copy under /tmp and passes it through launchArgumentsWithPlugins', () => {
  assert.match(SOURCE, /\/tmp\/28l-java-commands-check\/plugins-copy/);
  assert.match(SOURCE, /launchArgumentsWithPlugins\(/);
  for (const part of ['package.json', 'readme.md', 'snippets', 'dist']) {
    assert.ok(SOURCE.includes(part), `the copy takes ${part}`);
  }
  assert.doesNotMatch(SOURCE, /ROOT[^\n]*plugins[^\n]*writeFile|writeFile[^\n]*ROOT[^\n]*plugins/,
    'the driver never writes under the repository plugins folder');
});

test('the driver checks the built extension and prints the run package-build FAIL line with exit 2', () => {
  for (const id of COMMAND_IDS) {
    assert.ok(SOURCE.includes(id), `command id ${id} is checked`);
  }
  assert.ok(SOURCE.includes('dist/extension.js'), 'the built extension file is checked');
  assert.match(SOURCE, /FAIL java-commands-check: the built extension lacks /);
  assert.match(SOURCE, /run package-build for packages\/vscode-java in \/tmp\/28l-chat-merge first/);
  assert.match(SOURCE, /process\.exit\(2\)/);
});

test('the driver reads JAWATA_ENGINE_JAR and JAWATA_CHAT_SOURCE from the environment', () => {
  assert.ok(SOURCE.includes('JAWATA_ENGINE_JAR'));
  assert.ok(SOURCE.includes('JAWATA_CHAT_SOURCE'));
});

test('every READ line goes through the one helper that takes the picture first, so no say( comes before a picture(', () => {
  assert.match(SOURCE, /async function reportLine\(page, point, line\)/);
  assert.match(SOURCE, /reportLine\(/);
  const lines = SOURCE.split('\n');
  lines.forEach((line, i) => {
    if (/say\(\s*['`]READ /.test(line)) {
      assert.fail(`line ${i + 1} prints a READ with say( instead of reportLine(`);
    }
  });
  const helper = SOURCE.slice(SOURCE.indexOf('async function reportLine('));
  assert.ok(helper.indexOf('page.screenshot(') < helper.indexOf('console.log(line)'), 'the helper takes the picture before it prints');
});

test('the driver has a 900 s deadline constant and prints the not reached before the 900 s limit text', () => {
  assert.match(SOURCE, /900/);
  assert.ok(SOURCE.includes('not reached before the 900 s limit'));
});

test('the driver imports the five setting exports from the three setting modules', () => {
  assert.match(SOURCE, /import \{[^}]*\bprepareFormatterFixture\b[^}]*\brunFormatterSetting\b[^}]*\} from '\.\/java-setting-formatter\.mjs'/);
  assert.match(SOURCE, /import \{[^}]*\bprepareAnnotationFixture\b[^}]*\brunAnnotationSetting\b[^}]*\} from '\.\/java-setting-annotation\.mjs'/);
  assert.match(SOURCE, /import \{[^}]*\brunRuntimesSetting\b[^}]*\} from '\.\/java-setting-runtimes\.mjs'/);
});

test('the driver no longer names settingNotBuiltLine', () => {
  assert.doesNotMatch(SOURCE, /settingNotBuiltLine/);
});

test('the formatter and runtimes settings run in that order before runDapChecks, and the annotation setting runs after it', () => {
  const runs = [
    ['java-setting-formatter-profile', 'runFormatterSetting'],
    ['java-setting-runtimes', 'runRuntimesSetting'],
  ];
  let last = -1;
  for (const [name, fn] of runs) {
    const guard = SOURCE.indexOf(`wanted('${name}')`);
    const call = SOURCE.indexOf(`${fn}(settingsContext)`);
    assert.ok(guard > 0 && call > guard, `${fn} runs under wanted('${name}')`);
    assert.ok(call > last, `${fn} comes after the previous setting`);
    last = call;
  }
  const dap = SOURCE.indexOf('runDapChecks({');
  assert.ok(last < dap, 'the formatter and runtimes settings run before runDapChecks');
  const annotationGuard = SOURCE.lastIndexOf("wanted('java-setting-annotation-processing')");
  const annotation = SOURCE.indexOf('runAnnotationSetting(settingsContext)');
  assert.ok(annotationGuard > dap && annotation > dap, 'the annotation setting runs after runDapChecks');
});

test('the driver imports waitForPaletteRow and calls it inside runPalette before Enter, and no longer reads the palette once', () => {
  assert.match(SOURCE, /import \{[^}]*\bwaitForPaletteRow\b[^}]*\} from '\.\/java-commands-window\.mjs'/);
  const body = SOURCE.slice(SOURCE.indexOf('async function runPalette('), SOURCE.indexOf('function settingsTextOf'));
  const wait = body.indexOf('waitForPaletteRow(');
  const enter = body.indexOf("'Enter'");
  assert.ok(wait >= 0 && enter > wait, 'waitForPaletteRow runs before the Enter key');
  assert.doesNotMatch(SOURCE, /paletteReading\(/);
  assert.doesNotMatch(SOURCE, /paletteRowsOf\(/);
});

test('the driver imports pollUntil and bridgePidsOf and bridgePids reads through bridgePidsOf with rootPid appPid', () => {
  assert.match(SOURCE, /import \{[^}]*\bpollUntil\b[^}]*\bbridgePidsOf\b[^}]*\} from '\.\/java-commands-wait\.mjs'/);
  const body = SOURCE.slice(SOURCE.indexOf('function bridgePids('), SOURCE.indexOf('\n}\n', SOURCE.indexOf('function bridgePids(')));
  assert.match(body, /bridgePidsOf\(\{[^}]*rootPid: appPid/s);
  assert.doesNotMatch(SOURCE, /Number\(m\[2\]\) === appPid/);
});

test('the clean-workspace branch polls the pids between runPalette and bridgeRestartReading', () => {
  const branch = SOURCE.slice(SOURCE.indexOf("short === 'clean-workspace'"), SOURCE.indexOf("short === 'add-runtime'"));
  const run = branch.indexOf('runPalette(page, title)');
  const poll = branch.indexOf('pollUntil(');
  const reading = branch.indexOf('bridgeRestartReading({');
  assert.ok(run >= 0 && run < poll && poll < reading, 'runPalette, then pollUntil, then bridgeRestartReading');
});

test('the add-runtime branch polls the settings before runtimeReading', () => {
  const branch = SOURCE.slice(SOURCE.indexOf("short === 'add-runtime'"), SOURCE.indexOf("short === 'source-attach'"));
  const poll = branch.indexOf('pollUntil(');
  const reading = branch.indexOf('runtimeReading({');
  assert.ok(poll >= 0 && poll < reading, 'pollUntil runs before runtimeReading');
});

test('source-attach and the source-path branches read the page before the palette and give waitForNewToast answer to toastReading', () => {
  const branch = SOURCE.slice(SOURCE.indexOf("short === 'source-attach'"), SOURCE.indexOf("short === 'list-source-paths'"));
  const before = branch.indexOf('const before = await page.evaluate');
  const run = branch.indexOf('runPalette(page, title)');
  assert.ok(before >= 0 && before < run, 'the page is captured before runPalette');
  assert.match(branch, /waitForNewToast\(/);
  assert.match(branch, /toastReading\(\{ short, page: toast \}\)/);
  const wait = branch.indexOf('waitForNewToast(');
  assert.ok(wait < branch.indexOf('toastReading({ short, page: toast })'), 'waitForNewToast runs before toastReading');
});

test('list-source-paths asks the toast first, then the engine, then judges the engine answer', () => {
  const branch = SOURCE.slice(SOURCE.indexOf("short === 'list-source-paths'"), SOURCE.indexOf("short === 'create-module-info'"));
  const toast = branch.indexOf('waitForNewToast(');
  const engine = branch.indexOf('engineCommandAnswerOf(');
  const judge = branch.indexOf('sourcePathsAnswerReading({');
  assert.ok(toast >= 0 && toast < engine, 'the toast is awaited before the engine is asked');
  assert.ok(engine >= 0 && engine < judge, 'the engine answer is judged after it is asked');
  assert.ok(branch.includes('toastReading({ short, page: toast })'), 'the toast is read');
  assert.ok(branch.includes("'jawata.project.listSourcePaths'"), 'the engine command is asked');
  assert.ok(branch.includes('projectPath: PROJECT'), 'the command gets the project path');
  assert.ok(!branch.includes('openOutputChannel') && !branch.includes('readOutputEditorText'), 'the Output editor is not read');
});

test('engineCommandAnswerOf sends workspace/executeCommand with the argument, ends its bridge and logs nothing', () => {
  const start = SOURCE.indexOf('async function engineCommandAnswerOf(');
  assert.ok(start >= 0, 'engineCommandAnswerOf is defined');
  const end = SOURCE.indexOf('\n}\n', start);
  const body = SOURCE.slice(start, end);
  assert.ok(body.includes('workspace/executeCommand'), 'it sends workspace/executeCommand');
  assert.ok(body.includes('arguments: [argument]'), 'it sends the argument');
  assert.ok(body.includes('bridge.stdin.end()'), 'it ends the bridge');
  assert.ok(!body.includes('console.'), 'it prints nothing');
  assert.ok(!body.includes('bridgeStderr'), 'it does not return stderr');
});

test('the source-attach library entry is written into the project .classpath before the app starts', () => {
  const setup = SOURCE.slice(SOURCE.indexOf('freshFixtures(javaCommand);'), SOURCE.indexOf('app = await startApp('));
  assert.match(setup, /makeExtraJars\(javaCommand\)/);
  assert.match(setup, /\.classpath/);
  assert.match(setup, /kind="lib"/);
  assert.match(setup, /join\(EXTRA_LIBS, 'lib\.jar'\)/);
  assert.doesNotMatch(setup, /kind="src"/);
});

test('the Output editor readers openOutputChannel and readOutputEditorText are removed from the driver', () => {
  assert.ok(!SOURCE.includes('async function openOutputChannel('), 'openOutputChannel is removed');
  assert.ok(!SOURCE.includes('async function readOutputEditorText('), 'readOutputEditorText is removed');
});

test('snippetsCheck polls the widget until it holds text not Loading, and the single 800 ms read is gone', () => {
  const check = SOURCE.slice(SOURCE.indexOf('async function snippetsCheck('), SOURCE.indexOf('Starts the built app'));
  assert.match(check, /pollUntil\(/);
  assert.match(check, /'Loading\.\.\.'/);
  assert.doesNotMatch(SOURCE, /await sleep\(800\);/);
});

test('PALETTE puts import-project second to last, after paste and before clean-workspace', () => {
  const block = SOURCE.slice(SOURCE.indexOf('const PALETTE = ['), SOURCE.indexOf('];', SOURCE.indexOf('const PALETTE = [')));
  const entries = [...block.matchAll(/\['([a-z-]+)'/g)].map((m) => m[1]);
  assert.equal(entries[entries.length - 2], 'import-project');
  assert.equal(entries[entries.length - 3], 'paste');
  assert.equal(entries[entries.length - 1], 'clean-workspace');
});

test('freshFixtures calls both prepare functions with a settings scratch folder under SHOTS', () => {
  const start = SOURCE.indexOf('function freshFixtures(');
  const body = SOURCE.slice(start, SOURCE.indexOf('function runPalette', start));
  assert.match(body, /prepareFormatterFixture\(\{[^}]*scratchFolder[^}]*\}\)/s);
  assert.match(body, /prepareAnnotationFixture\(\{[^}]*scratchFolder[^}]*\}\)/s);
  assert.match(body, /wanted\('java-setting-formatter-profile'\)/);
  assert.match(body, /wanted\('java-setting-annotation-processing'\)/);
  assert.match(body, /join\(SHOTS, 'settings'\)/);
});

test('main resolves javaProgramPath before freshFixtures, and freshFixtures takes javaCommand', () => {
  const main = SOURCE.indexOf('async function main(');
  const resolve = SOURCE.indexOf('javaProgramPath({', main);
  const fresh = SOURCE.indexOf('freshFixtures(javaCommand)', main);
  assert.ok(resolve > 0 && fresh > resolve, 'javaProgramPath is resolved before the freshFixtures call');
  assert.match(SOURCE, /function freshFixtures\(javaCommand\)/);
});

test('settingsContext carries the ten keys and no serve, engineToken or token', () => {
  const start = SOURCE.indexOf('const settingsContext = {');
  assert.ok(start > 0, 'settingsContext is built');
  const block = SOURCE.slice(start, SOURCE.indexOf('};', start));
  for (const key of ['page', 'say', 'picture', 'sleep', 'wait', 'projectFolder', 'javaCommand', 'shotsFolder', 'homeFolder', 'scratchFolder', 'openFolder']) {
    assert.match(block, new RegExp(`\\b${key}\\b`), `settingsContext names ${key}`);
  }
  assert.doesNotMatch(block, /\b(serve|engineToken|token)\b/);
});

test('settingsContext hands openFolder on to openFolderInPopUp with the page and the folder', () => {
  const start = SOURCE.indexOf('const settingsContext = {');
  const block = SOURCE.slice(start, SOURCE.indexOf('};', start));
  assert.match(block, /openFolder:\s*\(page,\s*folder\)\s*=>\s*openFolderInPopUp\(page,\s*folder\)/);
});

// The prerequisite drive before a wanted reading (instruction 3 of 28l S10c 12a): it drives the readings a selected one needs, and prints nothing for them.
test('the driver imports prerequisitesOf from ./java-commands-select.mjs', () => {
  assert.match(SOURCE, /import \{[^}]*\bprerequisitesOf\b[^}]*\} from '\.\/java-commands-select\.mjs'/);
});

test('runCommands calls prerequisitesOf(short, SELECTED) before it calls effectReadingOf for the step itself', () => {
  const start = SOURCE.indexOf('async function runCommands(');
  const body = SOURCE.slice(start, SOURCE.indexOf('/** The name the runtimes.ts rules', start));
  const prerequisites = body.indexOf('prerequisitesOf(short, SELECTED)');
  const step = body.indexOf('const line = await effectReadingOf(');
  assert.ok(prerequisites >= 0, 'runCommands calls prerequisitesOf(short, SELECTED)');
  assert.ok(step > prerequisites, 'the prerequisites are driven before the step itself');
});

test('the prerequisite drive is not passed to reportLine: its loop drives the reading and prints nothing', () => {
  const start = SOURCE.indexOf('async function runCommands(');
  const body = SOURCE.slice(start, SOURCE.indexOf('/** The name the runtimes.ts rules', start));
  const prerequisites = body.indexOf('prerequisitesOf(short, SELECTED)');
  const step = body.indexOf('const line = await effectReadingOf(');
  assert.ok(prerequisites >= 0 && step > prerequisites, 'the prerequisite loop is found before the step');
  const loop = body.slice(prerequisites, step);
  assert.match(loop, /effectReadingOf\(/, 'the loop drives the prerequisite reading');
  assert.doesNotMatch(loop, /reportLine\(/, 'the loop prints nothing');
});

// The java-dap-* readings drive add-source-path first, silently, when the selection does not name it (28l S10c ide 18a).
test('the driver imports dapPrerequisitesOf from ./java-commands-select.mjs', () => {
  assert.match(SOURCE, /import \{[^}]*\bdapPrerequisitesOf\b[^}]*\} from '\.\/java-commands-select\.mjs'/);
});

test('runCommands calls dapPrerequisitesOf(SELECTED) after the step and before return result', () => {
  const start = SOURCE.indexOf('async function runCommands(');
  const body = SOURCE.slice(start, SOURCE.indexOf('/** The name the runtimes.ts rules', start));
  const step = body.indexOf('const line = await effectReadingOf(');
  const dap = body.indexOf('dapPrerequisitesOf(SELECTED)');
  const end = body.indexOf('return result;');
  assert.ok(dap > step, 'the dap prerequisite drive comes after the step line');
  assert.ok(end > dap, 'the dap prerequisite drive comes before return result');
});

test('the dap prerequisite drive calls effectReadingOf and does not call reportLine', () => {
  const start = SOURCE.indexOf('async function runCommands(');
  const body = SOURCE.slice(start, SOURCE.indexOf('/** The name the runtimes.ts rules', start));
  const dap = body.indexOf('dapPrerequisitesOf(SELECTED)');
  const loop = body.slice(dap, body.indexOf('return result;', dap));
  assert.match(loop, /effectReadingOf\(/, 'the loop drives the prerequisite reading');
  assert.doesNotMatch(loop, /reportLine\(/, 'the loop prints nothing');
});

// The paste step waits for the text of the pasted file through pollPastedText (28l S10c run 9d: it read the file the moment it was listed).
function pasteStepOf() {
  const start = SOURCE.indexOf("if (short === 'paste') {");
  return SOURCE.slice(start, SOURCE.indexOf('throw new Error(`no effect reading for', start));
}

test('the paste step calls pollPastedText and passes demo.b as the target package', () => {
  const step = pasteStepOf();
  assert.match(step, /pollPastedText\(/);
  assert.match(step, /targetPackage: 'demo\.b'/);
});

test('the paste step no longer calls pollUntil and no longer reads added[0] at once', () => {
  const step = pasteStepOf();
  assert.doesNotMatch(step, /pollUntil\(/);
  assert.doesNotMatch(step, /readFileSync\(join\(bFolder, added\[0\]\)/);
});

test('the driver imports pollPastedText from ./java-commands-wait.mjs', () => {
  assert.match(SOURCE, /import \{[^}]*\bpollPastedText\b[^}]*\} from '\.\/java-commands-wait\.mjs'/);
});

test('the picture helper is defined before the settings block', () => {
  assert.ok(SOURCE.indexOf('const picture = async (page, point)') < SOURCE.indexOf('const settingsContext = {'));
});

test('the driver never prints the engine token or the serve key', () => {
  assert.doesNotMatch(SOURCE, /console\.log\([^)]*(engineToken|JAWATA_KEY)/);
  assert.doesNotMatch(SOURCE, /say\([^)]*(engineToken|JAWATA_KEY)/);
});

test('the driver stops the app it started in a finally block', () => {
  assert.match(SOURCE, /finally\s*\{[\s\S]*stopApp\(/);
});

test('the driver imports parseOnly and calls it on process.argv before it starts anything', () => {
  assert.match(SOURCE, /import \{[^}]*\bparseOnly\b[^}]*\} from '\.\/java-commands-select\.mjs'/);
  assert.match(SOURCE, /parseOnly\(process\.argv\.slice\(2\)\)/);
  const callAt = SOURCE.indexOf('parseOnly(process.argv.slice(2))');
  assert.ok(callAt > 0 && callAt < SOURCE.indexOf('async function main'), 'the parse is outside and before main');
  assert.ok(SOURCE.indexOf('startApp(') > callAt, 'the parse comes before the app starts');
});

test('the driver exits 2 on a refused --only argument and passes only in the runDapChecks context', () => {
  assert.match(SOURCE, /FAIL java-commands-check: \$\{parsed\.message\}/);
  assert.match(SOURCE, /!parsed\.ok[\s\S]{0,200}process\.exit\(2\)/);
  assert.match(SOURCE, /runDapChecks\(\{(?:[^{}]|\{[^{}]*\})*\bonly\b(?:[^{}]|\{[^{}]*\})*\}\)/s);
});

test('the driver carries the usage comment for --only at its top', () => {
  assert.ok(SOURCE.slice(0, 2000).includes('--only=<READ name>[,<READ name>...]'));
});

test('the driver contains no pkill, killall or process.kill', () => {
  assert.doesNotMatch(SOURCE, /pkill|killall|process\.kill\(/);
});

test('the driver imports makeStandInPath and assertNoRealAgent, calls both, and passes standIn to the app start', () => {
  assert.match(SOURCE, /import \{[^}]*\bmakeStandInPath\b[^}]*\} from '\.\/agent-path\.mjs'/);
  assert.match(SOURCE, /import \{[^}]*\bassertNoRealAgent\b[^}]*\} from '\.\/agent-path\.mjs'/);
  assert.match(SOURCE, /makeStandInPath\(folders\.home\)/);
  assert.match(SOURCE, /assertNoRealAgent\(standIn, standIn\)/);
  assert.match(SOURCE, /uxLaunchEnvironment\(process\.env, \{ home: folders\.home, standIn \}\)/);
});

test('the driver defines engineSymbolsOf and calls symbolsReading for update-project and import-project', () => {
  assert.match(SOURCE, /async function engineSymbolsOf\(/);
  assert.match(SOURCE, /symbolsReading\(/);
  assert.match(SOURCE, /'update-project'[\s\S]{0,400}symbolsReading\(|symbolsReading\([\s\S]{0,400}'update-project'/);
  assert.match(SOURCE, /'import-project'[\s\S]{0,400}symbolsReading\(|symbolsReading\([\s\S]{0,400}'import-project'/);
});

test('the driver calls bridgeRestartReading for clean-workspace and reads the bridge pids with execFileSync and ps', () => {
  assert.match(SOURCE, /bridgeRestartReading\(/);
  assert.match(SOURCE, /execFileSync\(\s*'ps'/);
  assert.match(SOURCE, /--lsp/);
});

test('the driver prints no serve address, key or token through console.log', () => {
  assert.doesNotMatch(SOURCE, /console\.log\([^)]*(serve\.address|serve\.key|address|token)/);
});

test('the header no longer says engineSymbolsOf is not copied', () => {
  assert.doesNotMatch(SOURCE, /NOT copied from java-maven-check/);
});

test('the driver has no symbolLines, no App.java and no App query', () => {
  assert.doesNotMatch(SOURCE, /symbolLines/);
  assert.doesNotMatch(SOURCE, /App\.java/);
  assert.doesNotMatch(SOURCE, /'App'/);
});

test('the driver writes Added.java after startApp and queries Added for update-project', () => {
  const started = SOURCE.indexOf('app = await startApp(');
  const written = SOURCE.indexOf("'Added.java'");
  assert.ok(started > 0 && written > started, 'Added.java is written after the startApp call');
  assert.match(SOURCE, /query: 'Added'/);
  assert.match(SOURCE, /className: 'Added'/);
});

test('the driver queries Third for import-project and answers its pop-up with project2', () => {
  assert.match(SOURCE, /query: 'Third'/);
  assert.match(SOURCE, /className: 'Third'/);
  assert.match(SOURCE, /openFolderInPopUp\(page, PROJECT2\)/);
});

test('the driver defines openFolderInPopUp and calls it for the pop-up commands', () => {
  assert.match(SOURCE, /async function openFolderInPopUp\(/);
  assert.match(SOURCE, /openFolderInPopUp\(page, join\(EXTRA_LIBS/);
  assert.match(SOURCE, /openFolderInPopUp\(page, folder\)/);
});

test('the driver calls errorToastReading for compile and build, bridgeRestartReading, moduleInfoReading and sourcePathsAnswerReading', () => {
  assert.match(SOURCE, /errorToastReading\(/);
  assert.match(SOURCE, /bridgeRestartReading\(/);
  assert.match(SOURCE, /moduleInfoReading\(/);
  assert.match(SOURCE, /sourcePathsAnswerReading\(/);
});

test('clean-workspace is the last entry of PALETTE', () => {
  const block = SOURCE.slice(SOURCE.indexOf('const PALETTE = ['), SOURCE.indexOf('];', SOURCE.indexOf('const PALETTE = [')));
  const entries = [...block.matchAll(/\['([a-z-]+)'/g)].map((m) => m[1]);
  assert.equal(entries[entries.length - 1], 'clean-workspace');
});

test('toastReading is called only for the five commands that have TOAST_TEXT entries', () => {
  const calls = [...SOURCE.matchAll(/toastReading\(\{\s*short[^}]*\}\)/g)].map((m) => m[0]);
  for (const call of calls) {
    assert.match(call, /short(: 'source-attach'|: 'add-source-path'|: 'remove-source-path'|, page)/);
  }
  assert.doesNotMatch(SOURCE, /toastReading\(\{ short, page: toast \}\);\s*\n\s*await reportLine\(page, short/);
});

test('add-runtime types into the pop-up with the page keyboard and reads the settings through runtimeReading', () => {
  assert.match(SOURCE, /runtimeReading\(/);
  assert.match(SOURCE, /settingsTextOf\(folders\.home\)/);
  assert.match(SOURCE, /page\.keyboard\./);
  assert.doesNotMatch(SOURCE, /page\.evaluate\([^)]*(setValue|dispatchEvent)/);
});

test('paste makes exactly one paste, the palette command\'s, and reads the Java file that paste made in demo/b', () => {
  const start = SOURCE.indexOf("if (short === 'paste') {");
  const end = SOURCE.indexOf('throw new Error(`no effect reading for', start);
  assert.ok(start > 0 && end > start, 'the paste step is in SOURCE');
  const step = SOURCE.slice(start, end);
  assert.match(step, /pasteReading\(/);
  assert.match(step, /Control\+C/);
  assert.doesNotMatch(step, /Control\+V/);
  assert.equal(step.split('runPalette(page, title)').length - 1, 1);
  assert.match(step, /readdirSync/);
  assert.match(step, /'demo', 'b'/);
  assert.doesNotMatch(step, /join\([^)]*'demo', 'b', 'Pasted\.java'/);
});

test('snippets open Hello.java through quick open before the snippet is typed', () => {
  const check = SOURCE.indexOf('async function snippetsCheck(');
  const opened = SOURCE.indexOf("'Hello.java'", check);
  const typed = SOURCE.indexOf('const first = Object.values', check);
  assert.ok(opened > 0, 'Hello.java is typed into quick open inside snippetsCheck');
  assert.ok(opened > typed, 'Hello.java is opened in the snippets check, after the snippets file is read');
  assert.match(SOURCE, /Control\+P/);
});

test('the runDapChecks context has a wait object and a picture that takes page and point', () => {
  assert.match(SOURCE, /wait: \{/);
  assert.match(SOURCE, /settleMs/);
  assert.match(SOURCE, /pollMs/);
  assert.match(SOURCE, /docMs/);
  assert.match(SOURCE, /const picture = async \(page, point\)/);
  assert.match(SOURCE, /javaCommand, shotsFolder/);
});

test('no void line of an identifier remains in the driver', () => {
  assert.doesNotMatch(SOURCE, /^\s*void \w+;/m);
});

test('PALETTE lists list-source-paths between add-source-path and remove-source-path', () => {
  const block = SOURCE.slice(SOURCE.indexOf('const PALETTE = ['), SOURCE.indexOf('];', SOURCE.indexOf('const PALETTE = [')));
  const entries = [...block.matchAll(/\['([a-z-]+)'/g)].map((m) => m[1]);
  const at = (name) => entries.indexOf(name);
  assert.ok(at('add-source-path') < at('list-source-paths'), 'add-source-path comes before list-source-paths');
  assert.ok(at('list-source-paths') < at('remove-source-path'), 'list-source-paths comes before remove-source-path');
});

test('the driver resolves its java program with javaProgramPath and no longer uses JAVA_HOME ? join', () => {
  assert.match(SOURCE, /javaProgramPath\(\{/);
  assert.match(SOURCE, /import \{[^}]*\bjavaProgramPath\b[^}]*\} from '\.\/java-maven-reads\.mjs'/);
  assert.doesNotMatch(SOURCE, /process\.env\.JAVA_HOME \? join/);
});

test('the driver contains the no jar tool FAIL line for source-attach', () => {
  assert.match(SOURCE, /FAIL source-attach: no jar tool next to /);
});

test('run 9e paste: saveAllEditors is an async function that types File: Save All', () => {
  const start = SOURCE.indexOf('async function saveAllEditors(');
  assert.ok(start >= 0, 'saveAllEditors is not defined');
  const body = SOURCE.slice(start, SOURCE.indexOf('\n}\n', start));
  assert.ok(body.includes('File: Save All'), 'saveAllEditors does not type File: Save All');
});

test('run 9e paste: the readText of the paste branch calls saveAllEditors only after its own first read', () => {
  const branch = SOURCE.slice(SOURCE.indexOf("if (short === 'paste')"), SOURCE.indexOf('throw new Error(`no effect reading'));
  const readText = branch.slice(branch.indexOf('readText:'));
  const first = readText.indexOf('readFileSync(');
  const save = readText.indexOf('saveAllEditors(page)');
  const second = readText.indexOf('readFileSync(', first + 1);
  assert.ok(first >= 0, 'readText does not read the file');
  assert.ok(save > first, 'saveAllEditors is not called after the first read');
  assert.ok(second > save, 'the file is not read again after saveAllEditors');
});

test('run 9e paste: the paste branch still runs its palette title once and still calls pollPastedText and pasteReading', () => {
  const branch = SOURCE.slice(SOURCE.indexOf("if (short === 'paste')"), SOURCE.indexOf('throw new Error(`no effect reading'));
  assert.equal(branch.split('runPalette(page, title)').length - 1, 1, 'runPalette(page, title) is not called exactly once');
  assert.ok(branch.includes('pollPastedText('), 'pollPastedText is not called');
  assert.ok(branch.includes('pasteReading('), 'pasteReading is not called');
});
