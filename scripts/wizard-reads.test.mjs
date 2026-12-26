// Tests of the wizard reader: the verdict of the six wizard parts and the launch environment of the wizard check.
// Every test makes its folders under /tmp and removes them; none reads process.env.PATH or runs a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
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

test('wizardLaunchEnvironment with the folder of makeStandInPath answers PATH equal to that folder then the given system folder and HOME equal to folders.home', () => {
  const root = mkdtempSync('/tmp/wiz-ok-');
  try {
    const home = join(root, 'home');
    mkdirSync(home, { recursive: true });
    const standIn = makeStandInPath(root);
    const system = mkdtempSync(join(root, 'system-'));
    const env = wizardLaunchEnvironment({ PATH: '/usr/bin' }, { home, standIn, systemDirs: [system] });
    assert.equal(env.PATH, `${standIn}:${system}`);
    assert.equal(env.HOME, home);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
