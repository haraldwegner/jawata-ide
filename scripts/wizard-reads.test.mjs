// Tests of the wizard reader: the verdict of the six wizard parts and the launch environment of the wizard check.
// Every test makes its folders under /tmp and removes them; none reads process.env.PATH or runs a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WIZARD_PARTS, wizardVerdict, wizardLaunchEnvironment } from './wizard-reads.mjs';
import { makeStandInPath } from './agent-path.mjs';

function part(heading, error = '', bodyText = '') {
  return { heading, error, bodyText };
}

function sixParts() {
  return WIZARD_PARTS.map((heading) => {
    if (heading === 'jawata') return part(heading, '', 'Connect Create');
    return part(heading, `${heading}: the door is not running`, '');
  });
}

test('six parts read in order, five with their own failure text and jawata with none, give six ok lines and failed false', () => {
  const verdict = wizardVerdict(sixParts());
  assert.equal(verdict.failed, false);
  assert.deepEqual(
    verdict.lines,
    WIZARD_PARTS.map((name) => `READ wizard ${name}: ok`),
  );
});

test('a missing heading Licensing gives a FAIL line with heading not read and failed true', () => {
  const parts = sixParts().filter((p) => p.heading !== 'Licensing');
  const verdict = wizardVerdict(parts);
  assert.equal(verdict.failed, true);
  assert.ok(
    verdict.lines.includes('READ wizard Licensing: FAIL heading not read'),
    verdict.lines.join('\n'),
  );
});

test('an error Java: no door read under the heading Languages gives a failure text of another part line', () => {
  const parts = sixParts().map((p) =>
    p.heading === 'Languages' ? part('Languages', 'Java: no door', '') : p,
  );
  const verdict = wizardVerdict(parts);
  assert.ok(
    verdict.lines.includes('READ wizard Languages: FAIL failure text of another part: Java: no door'),
    verdict.lines.join('\n'),
  );
  assert.equal(verdict.failed, true);
});

test('a part Agent programs with no error and an empty bodyText gives a FAIL line with shows neither its failure text nor content', () => {
  const parts = sixParts().map((p) =>
    p.heading === 'Agent programs' ? part('Agent programs', '', '') : p,
  );
  const verdict = wizardVerdict(parts);
  assert.ok(
    verdict.lines.includes('READ wizard Agent programs: FAIL shows neither its failure text nor content'),
    verdict.lines.join('\n'),
  );
});

test('a part Defaults with no error and bodyText Theme: dark gives an ok line', () => {
  const parts = sixParts().map((p) =>
    p.heading === 'Defaults' ? part('Defaults', '', 'Theme: dark') : p,
  );
  const verdict = wizardVerdict(parts);
  assert.ok(verdict.lines.includes('READ wizard Defaults: ok'), verdict.lines.join('\n'));
});

test('wizardLaunchEnvironment throws naming the path when the stand-in folder holds a real cursor-agent file', () => {
  const root = mkdtempSync('/tmp/wiz-real-');
  try {
    const standIn = join(root, 'standin-bin');
    mkdirSync(standIn, { recursive: true });
    const realFile = join(standIn, 'cursor-agent');
    writeFileSync(realFile, '');
    const folders = { home: join(root, 'home'), standIn };
    assert.throws(
      () => wizardLaunchEnvironment({ PATH: '/usr/bin' }, folders),
      (err) => err.message.includes(realFile),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('wizardLaunchEnvironment with the folder of makeStandInPath answers PATH equal to that folder alone and HOME equal to folders.home', () => {
  const root = mkdtempSync('/tmp/wiz-ok-');
  try {
    const home = join(root, 'home');
    mkdirSync(home, { recursive: true });
    const standIn = makeStandInPath(root);
    const env = wizardLaunchEnvironment({ PATH: '/usr/bin' }, { home, standIn });
    assert.equal(env.PATH, standIn);
    assert.equal(env.HOME, home);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('VIEW_NEEDED_HEIGHT_PX is exactly 300', async () => {
  const { VIEW_NEEDED_HEIGHT_PX } = await import('./wizard-reads.mjs');
  assert.equal(VIEW_NEEDED_HEIGHT_PX, 300);
});

test("partSelector('jawataChat.wizard') is exactly .part[id$=\":jawataChat.wizard\"]", async () => {
  const { partSelector } = await import('./wizard-reads.mjs');
  assert.equal(partSelector('jawataChat.wizard'), '.part[id$=":jawataChat.wizard"]');
});

test('heightVerdict of the wizard at 322, at exactly 300 and at 299.6 gives an ok line, the last one rounded to 300 first', async () => {
  const { heightVerdict } = await import('./wizard-reads.mjs');
  assert.deepEqual(heightVerdict('wizard', 322), { line: 'READ wizard height: ok', failed: false });
  assert.deepEqual(heightVerdict('wizard', 300), { line: 'READ wizard height: ok', failed: false });
  assert.deepEqual(heightVerdict('wizard', 299.6), { line: 'READ wizard height: ok', failed: false });
});

test('heightVerdict of the wizard at 62.4 and at 299.4 gives a FAIL line with the height rounded to a whole pixel', async () => {
  const { heightVerdict } = await import('./wizard-reads.mjs');
  assert.deepEqual(heightVerdict('wizard', 62.4), { line: 'READ wizard height: FAIL 62 px, needs 300', failed: true });
  assert.deepEqual(heightVerdict('wizard', 299.4), { line: 'READ wizard height: FAIL 299 px, needs 300', failed: true });
});

test('heightVerdict of the screens at 100 gives a FAIL line naming 100 px, and of the wizard at null gives view not found', async () => {
  const { heightVerdict } = await import('./wizard-reads.mjs');
  assert.deepEqual(heightVerdict('screens', 100), { line: 'READ screens height: FAIL 100 px, needs 300', failed: true });
  assert.deepEqual(heightVerdict('wizard', null), { line: 'READ wizard height: FAIL view not found', failed: true });
});

test('viewPartHeight of a stand-in page that answers 322.5 gives 322.5 with one evaluate call whose second argument is the wizard selector, and null when evaluate answers null', async () => {
  const { viewPartHeight } = await import('./wizard-reads.mjs');
  const calls = [];
  const page = { evaluate: async (...args) => { calls.push(args); return 322.5; } };
  assert.equal(await viewPartHeight(page, 'jawataChat.wizard'), 322.5);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], '.part[id$=":jawataChat.wizard"]');
  const nullPage = { evaluate: async () => null };
  assert.equal(await viewPartHeight(nullPage, 'jawataChat.wizard'), null);
});

test('wizard-check.mjs holds viewPartHeight( and heightVerdict(, the first heightVerdict( after readParts(frame) and before the screenshot, and verdict.failed || height.failed', () => {
  const text = readFileSync(new URL('./wizard-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('viewPartHeight('));
  assert.ok(text.includes('heightVerdict('));
  const at = text.indexOf('heightVerdict(');
  assert.ok(at > text.indexOf('readParts(frame)'), 'heightVerdict( comes before readParts(frame)');
  assert.ok(at < text.indexOf('page.screenshot({ path: wizardScreenshotPath() })'), 'heightVerdict( comes after the screenshot');
  assert.ok(text.includes('verdict.failed || height.failed'));
});
