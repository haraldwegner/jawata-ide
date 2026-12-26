// Tests starter/studio-download.mjs with no network: the injected fetchFile reads a stand-in studio build from a folder under /tmp.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { downloadStudio, installStudio } from './studio-download.mjs';

const root = mkdtempSync(join(tmpdir(), 'studio-download-test-'));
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

// The stand-in studio build: its bytes, its sha-256, and a fetch that reads the build file named by the url's last part.
const standIn = join(root, 'stand-in');
mkdirSync(standIn);
const BUILD = Buffer.from('stand-in jawata studio build\n');
writeFileSync(join(standIn, 'jawata-studio.bin'), BUILD);
const SHA = createHash('sha256').update(BUILD).digest('hex');
const URL = 'https://example.test/jawata-studio.bin';
const fetchFile = async (url) => readFileSync(join(standIn, basename(url)));

// The version text with one studio entry for the platform.
function versionText(platform, sha256 = SHA) {
  return JSON.stringify({ studio: { [platform]: { url: URL, sha256, file: 'jawata-studio' } } });
}

function folderEmpty(folder) {
  return !existsSync(folder) || readdirSync(folder).length === 0;
}

test('a matching hash writes the build executable in the install folder and answers its path and hash', async () => {
  const installFolder = join(root, 'ok-install');
  const answer = await downloadStudio({ versionText: versionText('linux'), platform: 'linux', installFolder, fetchFile });
  const file = join(installFolder, 'jawata-studio');
  assert.equal(answer.file, file);
  assert.equal(answer.sha256, SHA);
  assert.deepEqual(readFileSync(file), BUILD);
  assert.equal(statSync(file).mode & 0o777, 0o755);
});

test('a wrong hash throws naming both 8-character prefixes and leaves the install folder empty', async () => {
  const installFolder = join(root, 'wrong-hash-install');
  const wrong = 'f'.repeat(64);
  await assert.rejects(
    downloadStudio({ versionText: versionText('linux', wrong), platform: 'linux', installFolder, fetchFile }),
    (err) => err.message.includes('ffffffff') && err.message.includes(SHA.slice(0, 8)),
  );
  assert.ok(folderEmpty(installFolder));
});

test('a platform with no entry throws naming the platform and writes nothing', async () => {
  const installFolder = join(root, 'no-platform-install');
  await assert.rejects(
    downloadStudio({ versionText: versionText('linux'), platform: 'plan9', installFolder, fetchFile }),
    /plan9/,
  );
  assert.ok(folderEmpty(installFolder));
});

test('installStudio writes the setting whose command is the downloaded file (ok by the studio rule)', async () => {
  const installFolder = join(root, 'setting-install');
  const settingsFile = join(root, 'setting-settings.json');
  await installStudio({ versionText: versionText('linux'), platform: 'linux', installFolder, settingsFile, fetchFile });
  const setting = JSON.parse(readFileSync(settingsFile, 'utf8'))['jawataChat.studio'];
  assert.equal(setting.command, join(installFolder, 'jawata-studio'));
  assert.equal(studioOf(setting).ok, true);
});

test('a failing download writes no setting: the settings file stays absent', async () => {
  const installFolder = join(root, 'failing-install');
  const settingsFile = join(root, 'failing-settings.json');
  await assert.rejects(
    installStudio({ versionText: versionText('linux', 'e'.repeat(64)), platform: 'linux', installFolder, settingsFile, fetchFile }),
  );
  assert.equal(existsSync(settingsFile), false);
});
