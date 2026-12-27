// Tests for scripts/java-setting-annotation.mjs: the reading of jawata.annotation.processing in the window check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  unresolvedProblems,
  annotationReading,
  prepareAnnotationFixture,
} from './java-setting-annotation.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = readFileSync(join(here, 'java-setting-annotation.mjs'), 'utf8');
const GENERATED = 'GeneratedHello cannot be resolved to a type';

function fakeTool(path, body) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
}

test('unresolvedProblems gives the GeneratedHello line when the Problems text has it', () => {
  const text = `Hello.java (1)\n  ${GENERATED}\n`;
  const lines = unresolvedProblems(text, 'GeneratedHello');
  assert.equal(lines.length, 1);
  assert.match(lines[0], /GeneratedHello cannot be resolved/);
});

test('unresolvedProblems gives no line when the Problems text has no GeneratedHello problem', () => {
  assert.deepEqual(unresolvedProblems('Hello.java (0)\n', 'GeneratedHello'), []);
});

test('annotationReading is ok when the setting was seen and no GeneratedHello problem is there', () => {
  const line = annotationReading({ problemsText: 'Hello.java (0)\n', settingSeen: true });
  assert.ok(line.startsWith('READ java-setting-annotation-processing: ok'), line);
});

test('annotationReading is FAIL with the problem line when GeneratedHello is still unresolved', () => {
  const line = annotationReading({ problemsText: `Hello.java (1)\n  ${GENERATED}\n`, settingSeen: true });
  assert.ok(line.startsWith('READ java-setting-annotation-processing: FAIL GeneratedHello cannot be resolved with the setting true: '), line);
  assert.ok(line.length <= 'READ java-setting-annotation-processing: FAIL '.length + 160, 'cut to 160 characters');
});

test('annotationReading is FAIL when the setting was not written to the settings file', () => {
  const line = annotationReading({ problemsText: 'Hello.java (0)\n', settingSeen: false });
  assert.ok(line.startsWith('READ java-setting-annotation-processing: FAIL the setting was not written to the settings file'), line);
});

test('the module exports prepareAnnotationFixture and runAnnotationSetting', () => {
  assert.match(SOURCE, /export function prepareAnnotationFixture\(/);
  assert.match(SOURCE, /export async function runAnnotationSetting\(/);
});

test('runAnnotationSetting writes the setting key with fs into the settings file', () => {
  assert.match(SOURCE, /jawata\.annotation\.processing/);
  assert.match(SOURCE, /writeFileSync\(/);
  assert.match(SOURCE, /\.theia/);
});

test('runAnnotationSetting takes the picture before it prints the reading line', () => {
  const run = SOURCE.slice(SOURCE.indexOf('export async function runAnnotationSetting('));
  assert.ok(run.indexOf('picture(') > 0, 'picture is called');
  assert.ok(run.indexOf('picture(') < run.indexOf('say('), 'picture comes before say');
});

test('runAnnotationSetting opens Hello.java through Control+P', () => {
  assert.match(SOURCE, /Control\+P/);
  assert.match(SOURCE, /Hello\.java/);
});

test('the module imports only node built-ins and no serve, engineToken or JAWATA_KEY', () => {
  for (const line of SOURCE.split('\n').filter((item) => /^import /.test(item) || /\} from '/.test(item))) {
    assert.match(line, /from '(node:[a-z_/]+|\.\/java-commands-reads\.mjs)'/, `import ${line}`);
  }
  assert.doesNotMatch(SOURCE, /\bserve\b|engineToken|JAWATA_KEY/);
});

test('the module text contains no processor-path.txt', () => {
  assert.doesNotMatch(SOURCE, /processor-path\.txt/);
});

test('runAnnotationSetting imports the folder, calls context.openFolder, then Compile Workspace, then Hello.java, in that order', () => {
  const run = SOURCE.slice(SOURCE.indexOf('export async function runAnnotationSetting('));
  const importAt = run.indexOf('Import Java Projects into Workspace');
  const openAt = run.indexOf('context.openFolder(');
  const compileAt = run.indexOf('Compile Workspace');
  const helloAt = run.indexOf('Hello.java', compileAt);
  assert.ok(importAt > 0, 'import is named');
  assert.ok(importAt < openAt, 'import comes before the Open pop-up');
  assert.ok(openAt < compileAt, 'Open comes before Compile Workspace');
  assert.ok(compileAt > 0 && compileAt < helloAt, 'Compile Workspace comes before Hello.java');
});

test('prepareAnnotationFixture with a fake javac and jar writes the project files and the processor jar', () => {
  const root = mkdtempSync(join(tmpdir(), 'java-setting-annotation-'));
  const scratchFolder = join(root, 'scratch');
  const javaCommand = join(root, 'bin', 'java');
  fakeTool(join(root, 'bin', 'javac'), 'mkdir -p "$2"\ntouch "$2/GenProcessor.class"');
  fakeTool(join(root, 'bin', 'jar'), 'touch "$2"');
  const project = join(scratchFolder, 'apt-proj');
  assert.equal(prepareAnnotationFixture({ scratchFolder, javaCommand }).ok, true);
  assert.match(readFileSync(join(project, '.project'), 'utf8'), /org\.eclipse\.jdt\.core\.javanature/);
  assert.match(readFileSync(join(project, '.classpath'), 'utf8'), /kind="lib" path="[^"]*processor\.jar"/);
  assert.match(readFileSync(join(project, 'src', 'Hello.java'), 'utf8'), /GeneratedHello/);
  const processor = join(scratchFolder, 'apt-proc', 'gen', 'GenProcessor.java');
  assert.match(readFileSync(processor, 'utf8'), /@SupportedAnnotationTypes\("\*"\)/);
  const services = join(scratchFolder, 'apt-proc', 'classes', 'META-INF', 'services', 'javax.annotation.processing.Processor');
  assert.match(readFileSync(services, 'utf8'), /gen\.GenProcessor/);
  assert.ok(existsSync(join(scratchFolder, 'apt-proc', 'processor.jar')), 'the jar is made');
});

test('prepareAnnotationFixture with no javac next to the java program writes the project files and does not throw', () => {
  const root = mkdtempSync(join(tmpdir(), 'java-setting-annotation-'));
  const scratchFolder = join(root, 'scratch');
  const javaCommand = join(root, 'no-javac-here', 'java');
  let result;
  assert.doesNotThrow(() => { result = prepareAnnotationFixture({ scratchFolder, javaCommand }); });
  assert.equal(result.ok, false);
  const project = join(scratchFolder, 'apt-proj');
  assert.ok(existsSync(join(project, '.project')), '.project is written');
  assert.ok(existsSync(join(project, '.classpath')), '.classpath is written');
  assert.ok(existsSync(join(project, 'src', 'Hello.java')), 'Hello.java is written');
  assert.ok(!existsSync(join(scratchFolder, 'apt-proc', 'processor.jar')), 'no jar is made');
});
