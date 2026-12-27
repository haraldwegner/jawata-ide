// Pre-flight gate of the Java window check: the serve file is fresh and readable, the engine bridge answers, and the app log lines that name the Java server.
import { bridgeReading, lspInitializeBytes, redactedLines, serveFreshReading, serveReading } from './java-real-reads.mjs';

// The part of a READ line after `FAIL `, or null when the line is an ok line.
const failureOf = (readLine) => {
  const match = /: FAIL (.*)$/.exec(readLine);
  return match === null ? null : match[1];
};

/**
 * The serve-file gate.
 *
 * @param {{ exists: boolean, mtimeMs: number, nowMs: number, text: string }} options the file's state and text
 * @returns {{ ok: boolean, line: string }} the verdict and its line
 */
export function serveGate({ exists, mtimeMs, nowMs, text }) {
  const fresh = serveFreshReading({ exists, mtimeMs, nowMs });
  const freshFailure = failureOf(fresh);
  if (freshFailure !== null) return { ok: false, line: `FAIL java-commands-check: ${freshFailure}` };
  const reading = serveReading(text);
  if (reading.ok === false) return { ok: false, line: `FAIL java-commands-check: no running engine: ${reading.why}` };
  return { ok: true, line: 'java-commands-check: the serve file is fresh and readable' };
}

/**
 * The engine-bridge gate: starts the bridge, waits, reads it, and always ends it.
 *
 * @param {{ startBridge: Function, waitMs: number, sleep: Function, secrets: unknown[] }} options the starter, the wait and its sleep, the secrets
 * @returns {Promise<{ ok: boolean, line: string }>} the verdict and its line
 */
export async function bridgeGate({ startBridge, waitMs, sleep, secrets }) {
  const bridge = startBridge();
  try {
    await sleep(waitMs);
    const reading = bridgeReading({ stderrText: bridge.stderrText(), exitCode: bridge.exitCode(), secrets });
    const failure = failureOf(reading);
    if (failure !== null) return { ok: false, line: `FAIL java-commands-check: the engine does not answer: ${failure}` };
    return { ok: true, line: 'java-commands-check: the engine bridge answered' };
  } finally {
    bridge.end();
  }
}

/**
 * The real bridge starter: starts the engine's --lsp bridge with the serve file's address and key, and sends it the initialize message.
 *
 * @param {{ spawn: Function, javaCommand: string, engineJar: string, serve: { engineUrl: string, engineToken: string } }} options
 * @returns {{ stderrText: Function, exitCode: Function, end: Function }} the bridge's readers and its end
 */
export function startBridgeOf({ spawn, javaCommand, engineJar, serve }) {
  const child = spawn(javaCommand, ['-jar', engineJar, '--lsp'], {
    stdio: ['pipe', 'ignore', 'pipe'],
    env: { ...process.env, JAWATA_URL: serve.engineUrl, JAWATA_KEY: serve.engineToken },
  });
  let stderr = '';
  let exit = null;
  child.stdin.on('error', () => {});
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  child.on('error', (err) => { stderr += `\n${err.message}`; });
  // A process ended by a signal has no exit code; -1 keeps it apart from a bridge still running (null).
  child.on('exit', (code) => { exit = code === null ? -1 : code; });
  child.stdin.write(lspInitializeBytes());
  return {
    stderrText: () => stderr,
    exitCode: () => exit,
    end: () => { child.stdin.end(); },
  };
}

/**
 * The app-log lines that name the Java server, redacted and cut, at most 12.
 *
 * @param {string} logText the app log
 * @param {unknown[]} secrets the secrets to replace
 * @returns {string[]} the prefixed lines
 */
export function serverFailureLines(logText, secrets) {
  const pattern = /Activating plugin 'jawata Java' failed|does not answer|jawata Java|language server|LanguageClient|crashed|Restarting server/i;
  const matching = logText.split('\n').filter((line) => pattern.test(line));
  return redactedLines(matching, secrets)
    .slice(0, 12)
    .map((line) => `SERVER LOG: ${line.slice(0, 300)}`);
}
