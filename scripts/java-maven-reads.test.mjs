// Tests the pure readers of the Maven window check on sample values; no window, no process is started.
import { existsSync, readFileSync } from 'node:fs';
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
  removedNoneReading,
  launchArgumentsWithPlugins,
  javaProgramPath,
  pickerAnswerPath,
} from './java-maven-reads.mjs';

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

test('welcomeOffersReading is ok when the welcome text holds both offers', () => {
  const welcomeText = `Get started with jawata Java\n${WALKTHROUGH_STEP_TITLES[0]}\n${WALKTHROUGH_STEP_TITLES[1]}`;
  assert.equal(welcomeOffersReading({ welcomeText }), 'READ java-welcome-offers: ok');
});

test('welcomeOffersReading fails and names the offer that is missing', () => {
  const welcomeText = `Get started\n${WALKTHROUGH_STEP_TITLES[0]}`;
  assert.equal(
    welcomeOffersReading({ welcomeText }),
    `READ java-welcome-offers: FAIL the welcome page lacks ${WALKTHROUGH_STEP_TITLES[1]}, it reads ${welcomeText}`,
  );
});

test('welcomeOffersReading fails for a text with neither offer', () => {
  assert.match(welcomeOffersReading({ welcomeText: 'nothing' }), /^READ java-welcome-offers: FAIL the welcome page lacks /);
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

test('the window driver opens the welcome page with the Welcome query and the walkthrough card, not Get Started', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  for (const name of ['WELCOME_QUERY', 'WALKTHROUGH_TITLE', 'welcomeMs', 'DIAG welcome-text']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
  assert.equal(text.includes("'Get Started'"), false, 'the driver still opens the page with Get Started');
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
