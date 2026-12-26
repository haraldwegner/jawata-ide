import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

/**
 * Checks that a Java program is at least the minimum major version the engine's
 * published version file names. It reads the file at versionFile (UTF-8, JSON) and
 * takes minimumJava from it when that is an integer; it runs javaCommand with
 * -version and reads the major version from its quoted version text. The module
 * holds no default minimum: the minimum comes only from the version file.
 *
 * @param {{ javaCommand: string, versionFile: string }} options
 * @returns {{ ok: boolean, found: number | null, minimum: number | null, message: string }}
 */
export function checkJava({ javaCommand, versionFile }) {
  let minimum = null;
  try {
    const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
    if (Number.isInteger(parsed?.minimumJava)) {
      minimum = parsed.minimumJava;
    }
  } catch {
    minimum = null;
  }
  if (minimum === null) {
    return {
      ok: false,
      found: null,
      minimum: null,
      message: `The minimum Java major version could not be read from ${versionFile}: minimum could not be read. The engine is not started.`,
    };
  }

  let text = '';
  let started = false;
  if (typeof javaCommand === 'string' && javaCommand.length > 0) {
    const run = spawnSync(javaCommand, ['-version'], { encoding: 'utf8', timeout: 10000 });
    if (!run.error) {
      started = true;
      text = `${run.stderr ?? ''}\n${run.stdout ?? ''}`;
    }
  }
  const quoted = /"([^"]+)"/.exec(text);
  const found = quoted ? readMajor(quoted[1]) : null;
  if (!started || found === null) {
    return {
      ok: false,
      found: null,
      minimum,
      message: `Java could not be run, or its version was not read, from ${javaCommand}. The minimum Java major version is ${minimum}. The engine is not started.`,
    };
  }

  if (found >= minimum) {
    return {
      ok: true,
      found,
      minimum,
      message: `Java major version ${found} was found; the minimum Java major version is ${minimum}.`,
    };
  }
  return {
    ok: false,
    found,
    minimum,
    message: `Java major version ${found} was found, but the minimum Java major version is ${minimum}. The engine is not started.`,
  };
}

function readMajor(version) {
  const old = /^1\.(\d+)/.exec(version);
  if (old) {
    return Number(old[1]);
  }
  const lead = /^(\d+)/.exec(version);
  return lead ? Number(lead[1]) : null;
}
