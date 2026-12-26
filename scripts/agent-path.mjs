// The agent path guard: a test run's PATH holds only the stand-in agent folder, and no real agent program can be found on it.
// This module reads files only in the folders of the PATH text it is given; it never reads process.env.PATH and never runs a file.
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const AGENT_PROGRAMS = ['cursor-agent', 'claude', 'claude-agent-acp', 'agy', 'copilot', 'codex'];

const MARKER = '# jawata stand-in agent program';
const STAND_IN_TEXT = `#!/bin/sh\n${MARKER}\nexit 0\n`;

// Makes <parent>/standin-bin with one executable stand-in file per agent program name; answers the folder's path.
export function makeStandInPath(parent) {
  const dir = join(parent, 'standin-bin');
  mkdirSync(dir, { recursive: true });
  for (const name of AGENT_PROGRAMS) {
    const file = join(dir, name);
    writeFileSync(file, STAND_IN_TEXT);
    chmodSync(file, 0o755);
  }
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

// Answers a copy of baseEnv with HOME at folders.home and PATH at exactly folders.standIn, after the guard passes.
export function launchEnvironment(baseEnv, folders) {
  assertNoRealAgent(folders.standIn, folders.standIn);
  return { ...baseEnv, HOME: folders.home, PATH: folders.standIn };
}
