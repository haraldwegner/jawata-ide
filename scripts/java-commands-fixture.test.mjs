// Pins the minimal Maven pom the window check writes for its fixture project: a groupId, a version, a packaging and a release
// level are all present, so the engine can load the project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixturePom } from './java-commands-fixture.mjs';

// The text of the element named tag, or null when it is absent.
function elementText(pom, tag) {
  const match = pom.match(new RegExp(`<${tag}>([^<]*)</${tag}>`));
  return match ? match[1] : null;
}

function occurrences(pom, tag) {
  return pom.split(`<${tag}>`).length - 1;
}

test('fixturePom holds a groupId with non-empty text', () => {
  const groupId = elementText(fixturePom('demo'), 'groupId');
  assert.ok(groupId !== null && groupId.trim() !== '', 'groupId element is missing or empty');
});

test('fixturePom names the artifact it is given', () => {
  assert.ok(fixturePom('demo').includes('<artifactId>demo</artifactId>'));
  assert.ok(fixturePom('demo2').includes('<artifactId>demo2</artifactId>'));
});

test('fixturePom holds a version with non-empty text', () => {
  const version = elementText(fixturePom('demo'), 'version');
  assert.ok(version !== null && version.trim() !== '', 'version element is missing or empty');
});

test('fixturePom is a jar', () => {
  assert.ok(fixturePom('demo').includes('<packaging>jar</packaging>'));
});

test('fixturePom holds the model version and the release level 21', () => {
  const pom = fixturePom('demo');
  assert.ok(pom.includes('<modelVersion>4.0.0</modelVersion>'));
  assert.ok(pom.includes('<maven.compiler.release>21</maven.compiler.release>'));
});

test('groupId, artifactId and version each appear exactly once', () => {
  const pom = fixturePom('demo');
  assert.equal(occurrences(pom, 'groupId'), 1);
  assert.equal(occurrences(pom, 'artifactId'), 1);
  assert.equal(occurrences(pom, 'version'), 1);
});

test('fixturePom is a project element ending in one newline', () => {
  const pom = fixturePom('demo');
  assert.ok(pom.startsWith('<project'));
  assert.ok(pom.endsWith('</project>\n'));
});

test('fixturePom refuses an empty or non-string artifactId, naming artifactId', () => {
  assert.throws(() => fixturePom(''), (error) => error instanceof Error && /artifactId/.test(error.message));
  assert.throws(() => fixturePom(42), (error) => error instanceof Error && /artifactId/.test(error.message));
});
