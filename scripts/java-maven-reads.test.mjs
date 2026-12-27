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

test('the window driver names the readers and the app helpers, and the environment name of the engine jar', () => {
  const text = readFileSync(join(here, 'java-maven-check.mjs'), 'utf8');
  for (const name of ['JAWATA_ENGINE_JAR', 'mavenViewsReading', 'createProjectReading', 'welcomeOffersReading', 'removedNoneReading', 'stopApp', 'assertNoRealAgent', 'makeStandInPath']) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
});
