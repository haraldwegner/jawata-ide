// Tests of the formatter-profile reading: the pure helpers on samples, the fixture writer in a temp folder, and the
// source rules the module must keep (no import of the driver, no key or token words, the picture taken before the line
// is said, Control+S and Format Document used).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  FORMATTER_PROFILE_XML,
  indentOf,
  formatterReading,
  prepareFormatterFixture,
} from './java-setting-formatter.mjs';

const MODULE_SOURCE = readFileSync(new URL('./java-setting-formatter.mjs', import.meta.url), 'utf8');

test('indentOf reads four spaces, two spaces, a tab and no indentation', () => {
  assert.equal(indentOf('class A {\n    void m() {\n    }\n}\n'), 4);
  assert.equal(indentOf('class A {\n  void m() {\n  }\n}\n'), 2);
  assert.equal(indentOf('class A {\n\tvoid m() {\n\t}\n}\n'), 'tab');
  assert.equal(indentOf('class A {}\n'), null);
});

test('formatterReading gives the ok line for four before and two after', () => {
  assert.equal(formatterReading({ before: 4, after: 2 }),
    'READ java-setting-formatter-profile: ok unset gave 4 spaces, the profile gave 2');
});

test('formatterReading names a first format that is not four', () => {
  assert.equal(formatterReading({ before: 3, after: 2 }),
    'READ java-setting-formatter-profile: FAIL the first format (setting unset) gave 3, expected 4');
});

test('formatterReading names a profile result that is not two', () => {
  assert.equal(formatterReading({ before: 4, after: 4 }),
    'READ java-setting-formatter-profile: FAIL the profile gave 4, expected 2');
});

test('formatterReading names a file that was not written after Save', () => {
  assert.equal(formatterReading({ before: 4, after: null }),
    'READ java-setting-formatter-profile: FAIL the file was not written after Save');
  assert.equal(formatterReading({ before: null, after: 2 }),
    'READ java-setting-formatter-profile: FAIL the file was not written after Save');
});

test('formatterReading cuts a long reason to 160 characters', () => {
  const line = formatterReading({ before: 'x'.repeat(400), after: 2 });
  assert.ok(line.startsWith('READ java-setting-formatter-profile: FAIL'));
  assert.ok(line.length <= 'READ java-setting-formatter-profile: FAIL '.length + 160);
});

test('the profile XML names space tabulation and indentation and size two', () => {
  assert.match(FORMATTER_PROFILE_XML, /id="org\.eclipse\.jdt\.core\.formatter\.tabulation\.char" value="space"/);
  assert.match(FORMATTER_PROFILE_XML, /id="org\.eclipse\.jdt\.core\.formatter\.tabulation\.size" value="2"/);
  assert.match(FORMATTER_PROFILE_XML, /id="org\.eclipse\.jdt\.core\.formatter\.indentation\.size" value="2"/);
});

test('the module exports the fixture writer and the reading, and takes the picture before it says the line', () => {
  assert.match(MODULE_SOURCE, /export async function runFormatterSetting/);
  assert.match(MODULE_SOURCE, /export function prepareFormatterFixture/);
  const pictureAt = MODULE_SOURCE.indexOf('picture(');
  const sayAt = MODULE_SOURCE.indexOf('say(');
  assert.ok(pictureAt > 0, 'the module calls picture');
  assert.ok(sayAt > pictureAt, 'picture is called before say');
});

test('the module writes settings.json through fs, presses Control+S and uses Format Document', () => {
  assert.match(MODULE_SOURCE, /settings\.json/);
  assert.match(MODULE_SOURCE, /writeFileSync|writeFile\(/);
  assert.match(MODULE_SOURCE, /Control\+S/);
  assert.match(MODULE_SOURCE, /Format Document/);
});

test('the module imports only node built-ins and the reads module, and never the driver', () => {
  const specifiers = [...MODULE_SOURCE.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
  for (const spec of specifiers) {
    assert.ok(spec.startsWith('node:') || spec === './java-commands-reads.mjs', `unexpected import ${spec}`);
  }
  assert.ok(!specifiers.includes('./java-commands-check.mjs'), 'the driver is not imported');
});

test('the module contains no serve, engineToken or JAWATA_KEY word', () => {
  assert.ok(!/\bserve\b/.test(MODULE_SOURCE), 'no serve');
  assert.ok(!MODULE_SOURCE.includes('engineToken'), 'no engineToken');
  assert.ok(!MODULE_SOURCE.includes('JAWATA_KEY'), 'no JAWATA_KEY');
});

test('prepareFormatterFixture writes the profile XML and the fixture class in a temp folder', () => {
  const root = mkdtempSync(join(tmpdir(), 'fmt-fixture-'));
  try {
    const projectFolder = join(root, 'project');
    const scratchFolder = join(root, 'scratch');
    mkdirSync(projectFolder, { recursive: true });
    mkdirSync(scratchFolder, { recursive: true });
    prepareFormatterFixture({ projectFolder, scratchFolder, javaCommand: 'java' });
    assert.ok(existsSync(join(scratchFolder, 'formatter-profile.xml')), 'the profile XML is written');
    const fixture = join(projectFolder, 'src', 'main', 'java', 'demo', 'a', 'Fmt.java');
    assert.ok(existsSync(fixture), 'the fixture class is written');
    assert.match(readFileSync(fixture, 'utf8'), /package demo\.a;/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
