// Tests starter/studio-setting.mjs on files under a folder made in /tmp; never touches the person's settings file.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { studioSettingFor, writeStudioSetting, removeStudioSetting } from './studio-setting.mjs';

const root = mkdtempSync(join(tmpdir(), 'studio-setting-test-'));
after(() => rmSync(root, { recursive: true, force: true }));

// A copy of the rule of jawata-chat's packages/vscode/src/studio.ts lines 95-104 (studioOf), the reader that starts the studio.
function studioOf(setting) {
  if (setting === undefined || setting === null || (setting.command === undefined && setting.args === undefined)) {
    return { ok: false, kind: 'no-studio-setting' };
  }
  const command = typeof setting.command === 'string' ? setting.command.trim() : '';
  const args = setting.args ?? [];
  if (command === '' || !Array.isArray(args) || args.some((a) => typeof a !== 'string')) {
    return { ok: false, kind: 'bad-studio-setting' };
  }
  return { ok: true, value: { command, args } };
}

function fresh(name) {
  return join(root, name);
}

test('the written file holds jawataChat.studio with a command inside the install folder and args --background', () => {
  const settings = fresh('a-settings.json');
  const installFolder = fresh('a-studio');
  writeStudioSetting(settings, studioSettingFor({ installFolder, file: 'jawata-studio' }));
  const written = JSON.parse(readFileSync(settings, 'utf8'));
  assert.deepEqual(written['jawataChat.studio'], { command: join(installFolder, 'jawata-studio'), args: ['--background'] });
  assert.ok(written['jawataChat.studio'].command.startsWith(installFolder));
});

test('every other key of a settings file given before is kept, in its order', () => {
  const settings = fresh('b-settings.json');
  writeFileSync(settings, '{"b.one": 1, "a.two": "x"}\n');
  writeStudioSetting(settings, studioSettingFor({ installFolder: fresh('b-studio'), file: 'jawata-studio' }));
  const written = JSON.parse(readFileSync(settings, 'utf8'));
  assert.deepEqual(Object.keys(written), ['b.one', 'a.two', 'jawataChat.studio']);
  assert.equal(written['b.one'], 1);
  assert.equal(written['a.two'], 'x');
});

test('a settings file that is not a JSON object is refused, naming the file, and left byte for byte unchanged', () => {
  for (const [name, text] of [['c-not-json.json', '{bad json'], ['c-array.json', '[1, 2]\n']]) {
    const settings = fresh(name);
    writeFileSync(settings, text);
    assert.throws(
      () => writeStudioSetting(settings, studioSettingFor({ installFolder: fresh('c-studio'), file: 'jawata-studio' })),
      new RegExp(name.replace('.', '\\.')),
    );
    assert.equal(readFileSync(settings, 'utf8'), text);
  }
});

test('a missing settings file is created with the setting', () => {
  const settings = fresh('d-missing').concat('.json');
  assert.equal(existsSync(settings), false);
  writeStudioSetting(settings, studioSettingFor({ installFolder: fresh('d-studio'), file: 'jawata-studio' }));
  assert.ok(JSON.parse(readFileSync(settings, 'utf8'))['jawataChat.studio']);
});

test('the studio-start rule finds the written setting, answers no-studio-setting after removal and for a file that never had the key', () => {
  const settings = fresh('e-settings.json');
  writeFileSync(settings, '{"keep.me": true}\n');
  writeStudioSetting(settings, studioSettingFor({ installFolder: fresh('e-studio'), file: 'jawata-studio' }));
  const found = studioOf(JSON.parse(readFileSync(settings, 'utf8'))['jawataChat.studio']);
  assert.equal(found.ok, true);
  assert.equal(found.value.args[0], '--background');

  removeStudioSetting(settings);
  const after = JSON.parse(readFileSync(settings, 'utf8'));
  assert.equal(after['keep.me'], true);
  assert.equal(studioOf(after['jawataChat.studio']).kind, 'no-studio-setting');

  const never = fresh('e-never.json');
  writeFileSync(never, '{"other": 1}\n');
  assert.equal(studioOf(JSON.parse(readFileSync(never, 'utf8'))['jawataChat.studio']).kind, 'no-studio-setting');
});
