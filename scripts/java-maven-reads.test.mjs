// Tests the pure readers of the Maven window check on sample values; no window, no process is started.
import { existsSync, readFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAVEN_VIEW_NAMES,
  CREATE_PROJECT_TITLE,
  WALKTHROUGH_STEP_TITLES,
  CREATE_PROJECT_FILE,
  mavenViewsReading,
  createProjectReading,
  welcomeOffersReading,
  viewWelcomeOffers,
  openLabelOf,
  acceptButtonLabelled,
  removedNoneReading,
  launchArgumentsWithPlugins,
  javaProgramPath,
  pickerAnswerPath,
  emptyFolder,
} from './java-maven-reads.mjs';

import * as maven from './java-maven-reads.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const MANIFEST = '/tmp/28l-chat-merge/packages/vscode-java/package.json';

test('mavenViewsReading is ok when the parts hold both Maven views', () => {
  assert.equal(
    mavenViewsReading({ parts: ['Java Projects', 'Maven', 'Outline'] }),
    'READ java-maven-views: ok',
  );
});

test('mavenViewsReading fails and names the view that is missing', () => {
  assert.equal(
    mavenViewsReading({ parts: ['Java Projects', 'Outline'] }),
    'READ java-maven-views: FAIL the parts lack Maven, they are Java Projects | Outline',
  );
});

test('mavenViewsReading fails and names both views for an empty parts list', () => {
  assert.equal(
    mavenViewsReading({ parts: [] }),
    'READ java-maven-views: FAIL the parts lack Java Projects, Maven, they are ',
  );
});

test('createProjectReading is ok when the folder holds pom.xml and the project name is shown in the parts', () => {
  assert.equal(
    createProjectReading({ folderFiles: ['pom.xml', 'src'], tabLabels: [], parts: ['demo'], projectName: 'demo' }),
    'READ java-create-project: ok',
  );
});

test('createProjectReading fails and names pom.xml when the folder lacks it', () => {
  assert.equal(
    createProjectReading({ folderFiles: ['src'], tabLabels: [], parts: ['demo'], projectName: 'demo' }),
    'READ java-create-project: FAIL the folder lacks pom.xml',
  );
});

test('createProjectReading fails and names the project when no view shows it', () => {
  assert.equal(
    createProjectReading({ folderFiles: ['pom.xml'], tabLabels: [], parts: ['Java Projects'], projectName: 'demo' }),
    'READ java-create-project: FAIL the project demo is not shown in the views',
  );
});

const WELCOME_OFFERS = [
  { view: 'Java Projects', text: 'No project loaded here. Create Java Project' },
  { view: 'Maven', text: 'No pom.xml open. Create Java Project' },
];

test('viewWelcomeOffers gives each empty-state text with its view name and no link markup', () => {
  const manifest = {
    contributes: {
      views: { explorer: [{ id: 'a', name: 'Java Projects' }, { id: 'b', name: 'Maven' }] },
      viewsWelcome: [
        { view: 'a', contents: 'No project.\n[Create Java Project](command:x.create)' },
        { view: 'b', contents: 'No pom.xml. [Create Java Project](command:x.create)' },
      ],
    },
  };
  assert.deepEqual(viewWelcomeOffers(manifest), [
    { view: 'Java Projects', text: 'No project. Create Java Project' },
    { view: 'Maven', text: 'No pom.xml. Create Java Project' },
  ]);
});

test('viewWelcomeOffers of the real manifest has the two views Java Projects and Maven', () => {
  const manifest = JSON.parse(readFileSync(join(here, '..', 'plugins', 'jawata-java', 'extension', 'package.json'), 'utf8'));
  assert.deepEqual(viewWelcomeOffers(manifest).map((offer) => offer.view), ['Java Projects', 'Maven']);
});

test('welcomeOffersReading is ok when the page holds both texts with newlines between their words', () => {
  const pageText = 'EXPLORER\nNo project loaded\nhere.  Create Java Project\nMAVEN\nNo pom.xml open.\nCreate Java Project';
  assert.equal(welcomeOffersReading({ pageText, offers: WELCOME_OFFERS }), 'READ java-welcome-offers: ok');
});

test('welcomeOffersReading fails naming the view whose text is not on the page, with an excerpt of at most 160 characters', () => {
  const pageText = `No project loaded here. Create Java Project\n${'filler '.repeat(60)}`;
  const line = welcomeOffersReading({ pageText, offers: WELCOME_OFFERS });
  assert.ok(line.startsWith('READ java-welcome-offers: FAIL the views lack the empty-state text of Maven'), line);
  const excerpt = line.slice(line.indexOf('the page reads ') + 'the page reads '.length);
  assert.ok(excerpt.length <= 160, `the excerpt is ${excerpt.length} characters`);
});

test('welcomeOffersReading names both views for the page text of the empty window', () => {
  const offers = [
    { view: 'Java Projects', text: "No Java project is loaded in this window's jawata workspace yet. Once one is, press Refresh above." },
    { view: 'Maven', text: 'No pom.xml is open in this window. Create Java Project' },
  ];
  const pageText = 'Welcome - demo-maven - jawata-ide EXPLORER OPEN EDITORS DEMO-MAVEN src .gitignore pom.xml JAWATA SPRINT MANAGER';
  assert.match(
    welcomeOffersReading({ pageText, offers }),
    /^READ java-welcome-offers: FAIL the views lack the empty-state text of Java Projects, Maven,/,
  );
});

test('openLabelOf answers the openLabel of the create command dialog', () => {
  const source = 'x();vscode.window.showOpenDialog({canSelectFolders:!0,openLabel:"Create the project here"});if(!l)';
  assert.equal(openLabelOf(source), 'Create the project here');
});

test('openLabelOf answers null when the text has no openLabel', () => {
  assert.equal(openLabelOf('x();vscode.window.showOpenDialog({canSelectFolders:!0});'), null);
});

test('acceptButtonLabelled answers the centre of the button whose text is the label', () => {
  const buttons = [
    { text: 'Cancel', x: 0, y: 0, width: 10, height: 10 },
    { text: 'Create the project here', x: 20, y: 0, width: 100, height: 20 },
  ];
  assert.deepEqual(acceptButtonLabelled(buttons, 'Create the project here'), { x: 70, y: 10 });
  assert.equal(acceptButtonLabelled(buttons, 'Open'), null);
});

test('openLabelOf of the built extension names the create command dialog label', () => {
  const built = readFileSync(join(here, '..', 'plugins', 'jawata-java', 'extension', 'dist', 'extension.js'), 'utf8');
  assert.equal(openLabelOf(built), 'Create the project here');
});

test('the window driver finds the folder pop-up accept button by the label of the built extension', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  assert.ok(text.includes('openLabelOf'), 'the driver does not name openLabelOf');
  assert.ok(text.includes('acceptButtonLabelled'), 'the driver does not name acceptButtonLabelled');
  assert.equal(text.includes('acceptButtonIn'), false, 'the driver still names acceptButtonIn');
});

// C5g f2: the loads reading. One Java bridge line, no toast on the page and no activation failure in the log: ok.
const JAR = '/tmp/28l-engine/jawata-engine.jar';
const OK_LOADS = { processList: `java -jar ${JAR} --lsp`, engineJar: JAR, pageText: 'Java Projects Maven', appLog: 'Activating plugin jawata Java done' };

test('C5g f2: mavenLoadsReading of one bridge line, a page with no toast and a log with no activation failure is ok', () => {
  assert.equal(maven.mavenLoadsReading(OK_LOADS), 'READ java-maven-loads: ok');
});

test('C5g f2: mavenLoadsReading with no engine line is FAIL and names 0 processes', () => {
  const line = maven.mavenLoadsReading({ ...OK_LOADS, processList: 'bash -c something' });
  assert.ok(line.startsWith('READ java-maven-loads: FAIL') && line.includes('0 processes'), line);
});

test('C5g f2: mavenLoadsReading with two bridge lines is FAIL and names 2 processes', () => {
  const line = maven.mavenLoadsReading({ ...OK_LOADS, processList: `java -jar ${JAR} --lsp\njava -jar ${JAR} --lsp` });
  assert.ok(line.startsWith('READ java-maven-loads: FAIL') && line.includes('2 processes'), line);
});

test('C5g f2: mavenLoadsReading with the crashed toast on the page is FAIL and names it', () => {
  const line = maven.mavenLoadsReading({ ...OK_LOADS, pageText: 'The jawata Java server crashed 5 times in the last 3 minutes' });
  assert.ok(line.startsWith('READ java-maven-loads: FAIL') && line.includes('server crashed'), line);
});

test('C5g f2: mavenLoadsReading with Restarting server failed on the page is FAIL', () => {
  const line = maven.mavenLoadsReading({ ...OK_LOADS, pageText: 'Restarting server failed' });
  assert.ok(line.startsWith('READ java-maven-loads: FAIL') && line.includes('Restarting server failed'), line);
});

test('C5g f2: mavenLoadsReading with the activation failure in the app log is FAIL and names the log line', () => {
  const log = "Activating plugin 'jawata Java' failed: Error: Pending response rejected since connection got disposed";
  const line = maven.mavenLoadsReading({ ...OK_LOADS, appLog: log });
  assert.ok(line.startsWith('READ java-maven-loads: FAIL') && line.includes("Activating plugin 'jawata Java' failed"), line);
});

test('C5g f2: mavenLoadsReading of a non-Java line that only mentions the jar is not a bridge: FAIL with 0 processes', () => {
  const line = maven.mavenLoadsReading({ ...OK_LOADS, processList: `vim ${JAR} --lsp` });
  assert.ok(line.startsWith('READ java-maven-loads: FAIL') && line.includes('0 processes'), line);
});

test('C5g f2: the driver names serveReading, realServerSettings and mavenLoadsReading', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  for (const name of ['serveReading', 'realServerSettings', 'mavenLoadsReading']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test("C5g f2: the driver no longer writes the literal bridge args at the setting", () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  assert.equal(text.includes("args: ['-jar', engineJar, '--lsp'] }"), false, 'the literal setting is still in the driver');
});

test('C5g f2: the driver prints no running engine and never prints the serve token', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  assert.ok(text.includes('no running engine'), 'the driver does not print no running engine');
  assert.equal(/(console\.log|say)\([^)]*engineToken/.test(text), false, 'a print names engineToken');
});

test('removedNoneReading is ok when no Maven view, no offer and no palette command is found', () => {
  assert.equal(
    removedNoneReading({ parts: ['Outline'], welcomeText: 'Get started', commandMatches: [] }),
    'READ java-removed-none: ok',
  );
});

test('removedNoneReading fails and names the Maven view that is still shown', () => {
  assert.equal(
    removedNoneReading({ parts: ['Maven'], welcomeText: '', commandMatches: [] }),
    'READ java-removed-none: FAIL still shows Maven',
  );
});

test('removedNoneReading fails and names the welcome offer that is still in the text', () => {
  const offer = WALKTHROUGH_STEP_TITLES[1];
  assert.equal(
    removedNoneReading({ parts: [], welcomeText: `Get started\n${offer}`, commandMatches: [] }),
    `READ java-removed-none: FAIL still shows ${offer}`,
  );
});

test('removedNoneReading fails when the palette still finds the command', () => {
  assert.equal(
    removedNoneReading({ parts: [], welcomeText: '', commandMatches: ['jawata Java: Create Java Project'] }),
    'READ java-removed-none: FAIL still shows the palette command jawata Java: Create Java Project',
  );
});

test('the exported names are the manifest texts, and the file names the command writes', () => {
  assert.ok(Array.isArray(MAVEN_VIEW_NAMES) && MAVEN_VIEW_NAMES.length === 2);
  assert.ok(MAVEN_VIEW_NAMES.some(name => name.includes('Maven')));
  assert.ok(WALKTHROUGH_STEP_TITLES.length === 2);
  assert.equal(CREATE_PROJECT_FILE, 'pom.xml');
  assert.ok(CREATE_PROJECT_TITLE.length > 0);
  if (!existsSync(MANIFEST)) {
    console.log(`skipped the manifest text test: ${MANIFEST} is missing`);
    return;
  }
  const manifest = readFileSync(MANIFEST, 'utf8');
  for (const name of [...MAVEN_VIEW_NAMES, CREATE_PROJECT_TITLE, ...WALKTHROUGH_STEP_TITLES]) {
    assert.ok(manifest.includes(name), `the manifest lacks ${name}`);
  }
});

test('launchArgumentsWithPlugins replaces the --plugins= argument with the given folder and keeps the others', () => {
  assert.deepEqual(
    launchArgumentsWithPlugins(['/r', '--plugins=local-dir:plugins', '--no-sandbox'], '/x/p'),
    ['/r', '--plugins=local-dir:/x/p', '--no-sandbox'],
  );
});

test('launchArgumentsWithPlugins with null gives a copy equal to the input', () => {
  const args = ['/r', '--plugins=local-dir:plugins'];
  const result = launchArgumentsWithPlugins(args, null);
  assert.deepEqual(result, args);
  assert.notEqual(result, args);
});

test('launchArgumentsWithPlugins appends the --plugins= argument when none is given', () => {
  const result = launchArgumentsWithPlugins(['/r', '--no-sandbox'], '/x/p');
  assert.equal(result[result.length - 1], '--plugins=local-dir:/x/p');
});

test('javaProgramPath takes the java of JAVA_HOME when that file exists', () => {
  assert.equal(javaProgramPath({ javaHome: '/opt/jdk', pathText: '', exists: (p) => p === '/opt/jdk/bin/java' }), '/opt/jdk/bin/java');
});

test('javaProgramPath takes the first java over PATH when JAVA_HOME is empty', () => {
  assert.equal(
    javaProgramPath({ javaHome: '', pathText: '/usr/local/bin:/usr/bin', exists: (p) => p === '/usr/bin/java' }),
    '/usr/bin/java',
  );
});

test('javaProgramPath answers null when no java exists', () => {
  assert.equal(javaProgramPath({ javaHome: '/opt/jdk', pathText: '/usr/bin', exists: () => false }), null);
});

test('the window driver starts the app with launchArgumentsWithPlugins and javaProgramPath, and names no THEIA_PLUGINS', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  assert.ok(text.includes('launchArgumentsWithPlugins'), 'the driver does not name launchArgumentsWithPlugins');
  assert.ok(text.includes('javaProgramPath'), 'the driver does not name javaProgramPath');
  assert.equal(text.includes('THEIA_PLUGINS'), false, 'the driver still names THEIA_PLUGINS');
});

test('the window driver stops the first app before the second start, and waits for the port to free', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  const stop = text.indexOf('stopApp(first.child');
  const second = text.indexOf('startApp({ folders: removedFolders');
  assert.ok(stop >= 0, 'the driver does not stop the first app');
  assert.ok(second > stop, 'the second start comes before the first app is stopped');
  assert.ok(text.includes('portFreeMs'), 'the driver does not wait for the port (portFreeMs)');
});

test('the window driver reads the empty-state offers of the two views, with the offers from the manifest', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  for (const name of ['viewWelcomeOffers', 'welcomeMs', 'DIAG welcome-text']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
  assert.equal(text.includes('WELCOME_QUERY'), false, 'the driver still opens the Welcome page');
  assert.equal(text.includes('WALKTHROUGH_TITLE'), false, 'the driver still clicks the walkthrough card');
});

test('emptyFolder leaves an existing scratch folder with no entry in it', () => {
  const folder = mkdtempSync('/tmp/28l-r7-b-');
  try {
    writeFileSync(join(folder, 'a.txt'), 'x');
    mkdirSync(join(folder, 'sub'));
    writeFileSync(join(folder, 'sub', 'b.txt'), 'y');
    assert.equal(emptyFolder(folder, { rmSync, mkdirSync }), folder);
    assert.deepEqual(readdirSync(folder), []);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('emptyFolder creates a folder that does not exist yet, empty', () => {
  const parent = mkdtempSync('/tmp/28l-r7-b-');
  try {
    const folder = join(parent, 'made');
    emptyFolder(folder, { rmSync, mkdirSync });
    assert.deepEqual(readdirSync(folder), []);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('emptyFolder refuses folders outside a 28l- scratch name before any rmSync call', () => {
  for (const folder of ['/tmp', '/home/harald/x', 'relative/path', '/tmp/other-name/x']) {
    const calls = [];
    const stub = { rmSync: (...args) => calls.push(args), mkdirSync: () => {} };
    assert.throws(() => emptyFolder(folder, stub), (error) => error.message.includes(folder));
    assert.deepEqual(calls, []);
  }
});

test('the window driver empties the Create folder and the workspace folder before its first app start', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  assert.ok(text.includes('emptyFolder(NEW_FOLDER_PARENT, { rmSync, mkdirSync })'), 'the driver does not empty NEW_FOLDER_PARENT');
  assert.ok(text.includes('emptyFolder(FOLDER, { rmSync, mkdirSync })'), 'the driver does not empty FOLDER');
  const first = text.indexOf('emptyFolder(');
  assert.ok(first !== -1 && first < text.indexOf('await startApp('), 'the first emptyFolder call is not before the first app start');
  assert.ok(text.indexOf('emptyFolder(FOLDER') < text.indexOf('const workspace = mavenFolder()'), 'the workspace folder is written before it is emptied');
});

test('pickerAnswerPath is the parent folder as typed, with no trailing slash', () => {
  assert.equal(pickerAnswerPath('/tmp/28l-java-maven/created', 'demo-maven'), '/tmp/28l-java-maven/created');
  assert.equal(pickerAnswerPath('/tmp/x/', 'p'), '/tmp/x');
});

test('pickerAnswerPath throws for a relative parent', () => {
  assert.throws(() => pickerAnswerPath('created', 'p'));
});

test('the window driver names pickerAnswerPath and the pop-up path field of java-check', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  assert.ok(text.includes('pickerAnswerPath'), 'the driver does not name pickerAnswerPath');
  assert.ok(text.includes('pathFieldIn'), 'the driver does not name pathFieldIn, the path field of the pop-up');
});

test('the window driver prints PICTURE lines and DIAG removed-parts lines', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  assert.ok(text.includes('PICTURE'), 'the driver does not print PICTURE');
  assert.ok(text.includes('DIAG removed-parts'), 'the driver does not print DIAG removed-parts');
});

test('the window driver names the readers and the app helpers, and the environment name of the engine jar', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  for (const name of ['JAWATA_ENGINE_JAR', 'mavenViewsReading', 'createProjectReading', 'welcomeOffersReading', 'removedNoneReading', 'stopApp', 'assertNoRealAgent', 'makeStandInPath']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

// C5g f2b: the engine's answer to workspace/symbol for the created project, read over the LSP bytes of the bridge.
const APP_SYMBOL = { name: 'App', location: { uri: 'file:///tmp/28l-java-maven/created/demo-maven/src/main/java/demo/App.java' } };

test('C5g f2b: lspRequestBytes writes an ASCII header with the byte length of the body, and a body with id, method and params', () => {
  const bytes = maven.lspRequestBytes(7, 'workspace/symbol', { query: 'App' });
  const text = bytes.toString('utf8');
  const headerEnd = text.indexOf('\r\n\r\n');
  assert.ok(headerEnd > 0, 'no header end');
  const header = text.slice(0, headerEnd);
  assert.match(header, /^Content-Length: \d+$/);
  const body = bytes.subarray(headerEnd + 4);
  assert.equal(Number(header.split(': ')[1]), body.length);
  assert.deepEqual(JSON.parse(body.toString('utf8')), { jsonrpc: '2.0', id: 7, method: 'workspace/symbol', params: { query: 'App' } });
});

test('C5g f2b: lspNotificationBytes writes a body with no id', () => {
  const bytes = maven.lspNotificationBytes('initialized', {});
  const text = bytes.toString('utf8');
  const body = JSON.parse(text.slice(text.indexOf('\r\n\r\n') + 4));
  assert.equal(body.method, 'initialized');
  assert.equal('id' in body, false, 'the notification has an id');
});

test('C5g f2b: lspAnswerOf returns the result of the frame asked for, undefined for a missing id, and ignores a cut last frame', () => {
  const frame = (id, result) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id, result });
    return `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;
  };
  const cut = frame(3, [{ name: 'x' }]).slice(0, 30);
  const stdout = frame(1, { capabilities: {} }) + frame(2, [APP_SYMBOL]) + cut;
  assert.deepEqual(maven.lspAnswerOf(stdout, 2), [APP_SYMBOL]);
  assert.deepEqual(maven.lspAnswerOf(stdout, 1), { capabilities: {} });
  assert.equal(maven.lspAnswerOf(stdout, 9), undefined);
  assert.equal(maven.lspAnswerOf(stdout, 3), undefined, 'the cut frame answered');
});

test('C5g f2b: mavenEngineAnswerReading is ok when the symbols hold App under the created project folder', () => {
  assert.equal(
    maven.mavenEngineAnswerReading({ symbols: [APP_SYMBOL], projectName: 'demo-maven' }),
    'READ java-maven-engine-answer: ok App file:///tmp/28l-java-maven/created/demo-maven/src/main/java/demo/App.java',
  );
});

test('C5g f2b: mavenEngineAnswerReading is FAIL when App lies under another folder', () => {
  const other = { name: 'App', location: { uri: 'file:///tmp/other/src/main/java/demo/App.java' } };
  const line = maven.mavenEngineAnswerReading({ symbols: [other], projectName: 'demo-maven' });
  assert.ok(line.startsWith('READ java-maven-engine-answer: FAIL'), line);
});

test('C5g f2b: mavenEngineAnswerReading of an empty answer is FAIL and names 0 symbols', () => {
  const line = maven.mavenEngineAnswerReading({ symbols: [], projectName: 'demo-maven' });
  assert.ok(line.startsWith('READ java-maven-engine-answer: FAIL') && line.includes('0 symbols'), line);
});

test('C5g f2b: mavenEngineAnswerReading of no answer is FAIL and says there is no answer', () => {
  const line = maven.mavenEngineAnswerReading({ symbols: undefined, projectName: 'demo-maven' });
  assert.ok(line.startsWith('READ java-maven-engine-answer: FAIL') && line.includes('no answer'), line);
});

test('C5g f2b: the driver starts the bridge, sends initialize, initialized and workspace/symbol, and names the engine-answer reading', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  for (const name of ['lspRequestBytes', 'lspNotificationBytes', 'lspAnswerOf', 'mavenEngineAnswerReading', 'workspace/symbol', 'engineAnswerMs']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});

test('C5g f2b: the driver writes rootUri from PROJECT_NAME', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  const line = text.split('\n').find((l) => l.includes('rootUri'));
  assert.ok(line !== undefined && line.includes('PROJECT_NAME'), `the rootUri line does not use PROJECT_NAME: ${line}`);
});

// C5h f2: the engine's answer is asked again until it settles, and its failure line says how often and for how long.
test('C5h f2: mavenAsksPlan asks at once with the interval, and stops at the limit', () => {
  assert.deepEqual(maven.mavenAsksPlan({ elapsedMs: 0, limitMs: 60000, intervalMs: 2000 }), { ask: true, waitMs: 2000 });
  assert.equal(maven.mavenAsksPlan({ elapsedMs: 60000, limitMs: 60000, intervalMs: 2000 }).ask, false);
});

test('C5h f2: mavenAnswerSettled is false for an empty list and for App under another folder, true for App under the created project', () => {
  const other = { name: 'App', location: { uri: 'file:///tmp/other/src/main/java/demo/App.java' } };
  assert.equal(maven.mavenAnswerSettled({ symbols: [], projectName: 'demo-maven' }), false);
  assert.equal(maven.mavenAnswerSettled({ symbols: [other], projectName: 'demo-maven' }), false);
  assert.equal(maven.mavenAnswerSettled({ symbols: [APP_SYMBOL], projectName: 'demo-maven' }), true);
});

test('C5h f2: mavenEngineAnswerReading FAIL names the asks and the waited milliseconds', () => {
  const line = maven.mavenEngineAnswerReading({ symbols: [], projectName: 'demo-maven', asks: 31, waitedMs: 60000, bridgeStderr: '' });
  assert.ok(line.includes('after 31 asks over 60000 ms'), line);
});

test('C5h f2: a FAIL with bridge stderr adds a DIAG line holding only the last 300 characters', () => {
  const stderr = `${'a'.repeat(400)}\nLAST-STDERR-LINE`;
  const out = maven.mavenEngineAnswerReading({ symbols: [], projectName: 'demo-maven', asks: 2, waitedMs: 4000, bridgeStderr: stderr });
  const diag = out.split('\n').find((l) => l.startsWith('DIAG java-maven-bridge-stderr: '));
  assert.ok(diag !== undefined, out);
  assert.ok(diag.includes('LAST-STDERR-LINE'), diag);
  assert.equal(diag.includes('a'.repeat(301)), false, 'the DIAG line holds more than 300 characters of the stderr');
});

test('C5h f2: no secret string appears in any line of the FAIL reading', () => {
  const out = maven.mavenEngineAnswerReading({ symbols: [], projectName: 'demo-maven', asks: 1, waitedMs: 2000, bridgeStderr: 'boot sekret-token-value', secrets: ['sekret-token-value'] });
  assert.equal(out.includes('sekret-token-value'), false, out);
  assert.ok(out.includes('<redacted>'), out);
});

test('C5h f2: the driver asks again and passes asks, waitedMs and secrets', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  for (const name of ['mavenAsksPlan', 'mavenAnswerSettled', 'engineAskMs', 'secrets:']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
  assert.equal(text.includes('console.log(serve.engine'), false, 'the driver prints the engine URL or key');
});

// C5h f2b: an answered ask that did not settle is followed by a pause, so the engine is asked about once per WAIT.engineAskMs.
test('C5h f2b: the driver pauses WAIT.engineAskMs after an answered ask that did not settle', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  const start = text.indexOf('async function engineSymbolsOf');
  assert.ok(start !== -1, 'the driver has no engineSymbolsOf');
  const body = text.slice(start, text.indexOf('\n}\n', start));
  const brk = body.indexOf('|| !plan.ask) break;');
  const pause = body.indexOf('await sleep(WAIT.engineAskMs)');
  assert.ok(brk !== -1, 'the break line is not in engineSymbolsOf');
  assert.ok(pause > brk, 'no await sleep(WAIT.engineAskMs) follows the break line in engineSymbolsOf');
});

test('C5g f2b: the driver prints no line with the serve key', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  assert.equal(/(console\.log|say)\([^)]*engineToken/.test(text), false, 'a print names engineToken');
});
