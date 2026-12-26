// Downloads the published jawata studio build for a platform, checks its sha-256, installs it executable and writes jawataChat.studio.
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { studioSettingFor, writeStudioSetting } from './studio-setting.mjs';

/**
 * Fetches the studio build the version text names for a platform, checks it, and installs it.
 * The hash is checked before the install folder is created, so a refused build leaves nothing behind.
 * @param {{versionText: string, platform: string, installFolder: string, fetchFile: (url: string) => Promise<Buffer>}} options
 *   versionText is the content of the version file; fetchFile resolves to the bytes of a url
 * @returns {Promise<{file: string, sha256: string}>} the installed file's full path and the hash of its bytes
 * @throws {Error} naming the platform when the version text has no entry for it, or naming the expected and actual
 *   hash prefixes (8 characters) when the hash differs
 */
export async function downloadStudio({ versionText, platform, installFolder, fetchFile }) {
  const entry = JSON.parse(versionText)?.studio?.[platform];
  if (!entry) throw new Error(`the version file has no studio build for the platform ${platform}`);
  const bytes = await fetchFile(entry.url);
  const actual = createHash('sha256').update(bytes).digest('hex');
  const expected = String(entry.sha256).toLowerCase();
  if (actual !== expected) {
    throw new Error(`the studio build hash differs: expected ${expected.slice(0, 8)}, got ${actual.slice(0, 8)}; nothing is installed`);
  }
  mkdirSync(installFolder, { recursive: true });
  const file = join(installFolder, entry.file);
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, bytes);
  chmodSync(temporary, 0o755);
  renameSync(temporary, file);
  return { file, sha256: actual };
}

/**
 * Downloads the studio build (see downloadStudio) and writes jawataChat.studio in the settings file to start it.
 * @param {{versionText: string, platform: string, installFolder: string, settingsFile: string, fetchFile: (url: string) => Promise<Buffer>}} options
 * @returns {Promise<{file: string, sha256: string}>} the answer of downloadStudio
 * @throws {Error} as downloadStudio does; then no setting is written
 */
export async function installStudio({ versionText, platform, installFolder, settingsFile, fetchFile }) {
  const answer = await downloadStudio({ versionText, platform, installFolder, fetchFile });
  writeStudioSetting(settingsFile, studioSettingFor({ installFolder, file: basename(answer.file) }));
  return answer;
}
