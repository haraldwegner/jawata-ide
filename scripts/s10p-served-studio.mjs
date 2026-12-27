// The relay that stands in for the studio command in a served run (C5h f1): the extension starts it as
//   node s10p-served-studio.mjs <handoffDir> <servePath> [--editor-folder <folder> ...]
// It reads the serve file (the live engine's address and key), writes the answer file <handoffDir>/<handoffIdOf(folders)>.json
// (state ready, or failed when the serve file cannot be read), writes studio-door.json (mode 0600) into the handoff folder, and exits 0.
// It prints no value of the serve file.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handoffIdOf, servedHandoffText, doorFileReading } from './s10p-reads.mjs';

/**
 * The folders named after each `--editor-folder` flag in the extension's arguments.
 *
 * @param {string[]} args the arguments after the serve path
 * @returns {string[]}
 */
function folderArgs(args) {
  const folders = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--editor-folder' && i + 1 < args.length) folders.push(args[i + 1]);
  }
  return folders;
}

/**
 * Runs the relay: writes the answer file and the door file, and returns the exit code (0).
 *
 * @returns {number}
 */
function main() {
  const handoffDir = process.argv[2];
  const servePath = process.argv[3];
  const folders = folderArgs(process.argv.slice(4));
  let serveText;
  try {
    serveText = readFileSync(servePath, 'utf8');
  } catch {
    const answer = { folders, workspace: 'served-engine', url: '', key: '', state: 'failed', message: `the serve file ${servePath} cannot be read` };
    writeFileSync(join(handoffDir, `${handoffIdOf(folders)}.json`), JSON.stringify(answer));
    return 0;
  }
  const handoff = servedHandoffText({ serveText, folders });
  if (!handoff.ok) {
    const answer = { folders, workspace: 'served-engine', url: '', key: '', state: 'failed', message: handoff.why };
    writeFileSync(join(handoffDir, `${handoffIdOf(folders)}.json`), JSON.stringify(answer));
    return 0;
  }
  writeFileSync(join(handoffDir, `${handoffIdOf(folders)}.json`), handoff.text);
  const door = doorFileReading(serveText);
  if (door.ok) writeFileSync(join(handoffDir, 'studio-door.json'), door.text, { mode: 0o600 });
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
