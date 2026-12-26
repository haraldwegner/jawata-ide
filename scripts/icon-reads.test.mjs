// S9 merge M2: the pure decision of the icon check, on texts and stand-ins for the file system. No window, no build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { iconFailures } from './icon-reads.mjs';

const PNG = [137, 80, 78, 71, 13, 10, 26, 10];
const PROJECT = '/proj';

const configWithIcon = (icon) => [
  'const config = {',
  '  electron: {',
  '    windowOptions: {',
  `      icon: "${icon}"`,
  '    }',
  '  }',
  '};',
].join('\n');

const fileNoSuch = () => false;
const pngOf = () => PNG;

test('a config whose window icon is resources/icons/icon.png, a file that exists and a PNG signature answers no failure', () => {
  const failures = iconFailures({
    electronMainText: configWithIcon('resources/icons/icon.png'),
    projectPath: PROJECT,
    fileExists: () => true,
    firstBytes: pngOf,
  });
  assert.deepEqual(failures, []);
});

test('a config whose window options hold no icon answers one failure that contains no icon in the window options', () => {
  const failures = iconFailures({
    electronMainText: 'const config = {\n  electron: {\n    windowOptions: {}\n  }\n};',
    projectPath: PROJECT,
    fileExists: () => true,
    firstBytes: pngOf,
  });
  assert.equal(failures.length, 1);
  assert.ok(failures[0].includes('no icon in the window options'), failures[0]);
});

test('a text with no const config object answers one failure that contains config not found', () => {
  const failures = iconFailures({
    electronMainText: 'const other = { a: 1 };',
    projectPath: PROJECT,
    fileExists: () => true,
    firstBytes: pngOf,
  });
  assert.equal(failures.length, 1);
  assert.ok(failures[0].includes('config not found'), failures[0]);
});

test('a relative icon is resolved against the project path, and a missing file answers a failure with that absolute path and missing', () => {
  const resolved = path.resolve(PROJECT, 'resources/icons/icon.png');
  const failures = iconFailures({
    electronMainText: configWithIcon('resources/icons/icon.png'),
    projectPath: PROJECT,
    fileExists: fileNoSuch,
    firstBytes: pngOf,
  });
  assert.equal(failures.length, 1);
  assert.ok(failures[0].includes(resolved), failures[0]);
  assert.ok(failures[0].includes('missing'), failures[0]);
});

test('a file whose first bytes are not the PNG signature answers a failure that contains the path and not a PNG', () => {
  const resolved = path.resolve(PROJECT, 'resources/icons/icon.png');
  const failures = iconFailures({
    electronMainText: configWithIcon('resources/icons/icon.png'),
    projectPath: PROJECT,
    fileExists: () => true,
    firstBytes: () => [0, 0, 0, 0, 0, 0, 0, 0],
  });
  assert.equal(failures.length, 1);
  assert.ok(failures[0].includes(resolved), failures[0]);
  assert.ok(failures[0].includes('not a PNG'), failures[0]);
});

test('an absolute icon path in the config is used as it is', () => {
  const seen = [];
  const failures = iconFailures({
    electronMainText: configWithIcon('/abs/icon.png'),
    projectPath: PROJECT,
    fileExists: (p) => { seen.push(p); return true; },
    firstBytes: pngOf,
  });
  assert.deepEqual(failures, []);
  assert.deepEqual(seen, ['/abs/icon.png']);
});

// The built file quotes its keys (src-gen/backend/electron-main.js); these texts have the same form.
const quotedConfig = (windowOptionsLines) => [
  '    const config = {',
  '        "electron": {',
  ...windowOptionsLines,
  '        }',
  '    };',
].join('\n');

test('a quoted-key config whose window icon is resources/icons/icon.png, a file that exists and a PNG signature answers no failure', () => {
  const failures = iconFailures({
    electronMainText: quotedConfig([
      '            "windowOptions": {',
      '                "icon": "resources/icons/icon.png"',
      '            }',
    ]),
    projectPath: PROJECT,
    fileExists: () => true,
    firstBytes: pngOf,
  });
  assert.deepEqual(failures, []);
});

test('a quoted-key config whose window options are empty answers no icon in the window options, though another object after them has an icon', () => {
  const failures = iconFailures({
    electronMainText: quotedConfig([
      '            "windowOptions": {},',
      '            "somethingElse": {',
      '                "icon": "resources/icons/other.png"',
      '            }',
    ]),
    projectPath: PROJECT,
    fileExists: () => true,
    firstBytes: pngOf,
  });
  assert.equal(failures.length, 1);
  assert.ok(failures[0].includes('no icon in the window options'), failures[0]);
});

test('a quoted-key config with the window options on one line and a missing file answers a failure with the resolved absolute path and missing', () => {
  const resolved = path.resolve(PROJECT, 'resources/icons/icon.png');
  const failures = iconFailures({
    electronMainText: quotedConfig([
      '            "windowOptions": { "icon": "resources/icons/icon.png" }',
    ]),
    projectPath: PROJECT,
    fileExists: fileNoSuch,
    firstBytes: pngOf,
  });
  assert.equal(failures.length, 1);
  assert.ok(failures[0].includes(resolved), failures[0]);
  assert.ok(failures[0].includes('missing'), failures[0]);
});
