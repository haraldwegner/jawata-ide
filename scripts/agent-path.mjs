// The agent path guard: a test run's PATH holds only the stand-in agent folder, and no real agent program can be found on it.
// This module reads files only in the folders of the PATH text it is given; it never reads process.env.PATH and never runs a file.
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const AGENT_PROGRAMS = ['cursor-agent', 'claude', 'claude-agent-acp', 'agy', 'copilot', 'codex'];

const MARKER = '# jawata stand-in agent program';
const STAND_IN_TEXT = `#!/bin/sh\n${MARKER}\nexit 0\n`;

// The program the app's shutdown needs: a link to it is made in the stand-in folder, the first of these that exists.
export const PS_CANDIDATES = ['/usr/bin/ps', '/bin/ps'];

// Makes <parent>/standin-bin with one executable stand-in file per agent program name, and a symbolic link named ps
// to the first of psCandidates that exists (checked each time); throws naming every candidate when none exists. Answers the folder's path.
export function makeStandInPath(parent, psCandidates = PS_CANDIDATES) {
  const dir = join(parent, 'standin-bin');
  mkdirSync(dir, { recursive: true });
  for (const name of AGENT_PROGRAMS) {
    const file = join(dir, name);
    writeFileSync(file, STAND_IN_TEXT);
    chmodSync(file, 0o755);
  }
  const target = psCandidates.find(candidate => existsSync(candidate));
  if (target === undefined) {
    throw new Error(`no ps program found; looked at: ${psCandidates.join(', ')}`);
  }
  symlinkSync(target, join(dir, 'ps'));
  return dir;
}

// Answers, in PATH order, the full path of every agent-named file in a listed folder that is not a stand-in.
// The second argument is accepted and ignored: stand-in files are told apart by their marker line.
export function realAgentsOnPath(pathText) {
  const found = [];
  for (const folder of String(pathText).split(':')) {
    if (folder === '') continue;
    for (const name of AGENT_PROGRAMS) {
      const file = join(folder, name);
      if (!existsSync(file)) continue;
      if (!statSync(file).isFile()) continue;
      const text = readFileSync(file, 'utf8');
      if (!text.includes(MARKER)) found.push(file);
    }
  }
  return found;
}

// Throws naming every real agent program on the PATH text; returns nothing when there is none.
export function assertNoRealAgent(pathText, standIn) {
  const real = realAgentsOnPath(pathText, standIn);
  if (real.length > 0) {
    throw new Error(`a real agent program is on the PATH: ${real.join(', ')}`);
  }
}

// Answers a copy of baseEnv with HOME at folders.home and PATH at the stand-in folder alone, after the guard scans that folder.
export function launchEnvironment(baseEnv, folders) {
  assertNoRealAgent(folders.standIn, folders.standIn);
  return { ...baseEnv, HOME: folders.home, PATH: folders.standIn };
}
