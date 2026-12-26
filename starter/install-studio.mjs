#!/usr/bin/env node
// Command line over installStudio: node starter/install-studio.mjs <versionFile> <installFolder> <settingsFile>.
// It carries no logic of its own: it reads the version file, uses process.platform, and prints the answer.
import { readFileSync } from 'node:fs';
import { installStudio } from './studio-download.mjs';

/**
 * Fetches a url with the global fetch; a non-2xx answer is an error.
 * @param {string} url the address to fetch
 * @returns {Promise<Buffer>} the bytes answered
 */
async function fetchFile(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  return Buffer.from(await answer.arrayBuffer());
}

const [versionFile, installFolder, settingsFile] = process.argv.slice(2);
try {
  const answer = await installStudio({
    versionText: readFileSync(versionFile, 'utf8'),
    platform: process.platform,
    installFolder,
    settingsFile,
    fetchFile,
  });
  console.log(`studio installed: ${answer.file}`);
  process.exit(0);
} catch (err) {
  console.log(err.message);
  process.exit(1);
}
