// The window driver's folders for one run: a new profile folder and a new HOME folder, made under a parent folder and removed when the run ends.
// Nothing here starts a window; it only makes and removes the two folders, and ends the app with stopApp.
// The folders are removed after the app has ended, so a process still writing into one is given time to finish.
// It also holds freePort, which picks the window's free debug port, and waitForDebugPort, which waits for that port to answer.
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'node:net';

// Makes a new empty profile folder and a new empty HOME folder under the parent, and answers their paths.
export function makeRunFolders(parent) {
  return {
    profile: mkdtempSync(join(parent, '28l-ide-window-profile-')),
    home: mkdtempSync(join(parent, '28l-ide-window-run-home-')),
  };
}

// Removes the profile and HOME folders of a run with the files in them; it does not throw when they are already gone.
// A process of the run may still be writing into a folder, so each removal retries for a while before it gives up.
export function removeRunFolders(folders) {
  for (const folder of [folders.profile, folders.home]) {
    removeWithRetries(folder);
  }
}

// Removes one folder with its files; rmSync(recursive) does not retry in Node, so a folder that a live process refills
// (ENOTEMPTY) is removed again after 250 ms, up to 20 times, and the error is thrown only when every attempt failed.
const pause = new Int32Array(new SharedArrayBuffer(4));
function removeWithRetries(folder) {
  for (let attempt = 0; ; attempt++) {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
      return;
    } catch (error) {
      if (error.code !== 'ENOTEMPTY' || attempt >= 20) throw error;
      Atomics.wait(pause, 0, 0, 250);
    }
  }
}

// Ends the app: signals it with SIGTERM and waits up to termMs for hasEnded; if it has not ended, signals SIGKILL and waits up to killMs.
// Signals nothing when hasEnded already answers true. Answers true when hasEnded became true, false otherwise.
export async function stopApp(child, hasEnded, options = {}) {
  const termMs = options.termMs ?? 10000;
  const killMs = options.killMs ?? 5000;
  if (typeof hasEnded !== 'function') hasEnded = () => child.exitCode !== null || child.signalCode !== null;
  if (hasEnded()) return true;
  signalQuietly(child);
  if (await waitFor(hasEnded, termMs)) return true;
  signalQuietly(child, 'SIGKILL');
  return waitFor(hasEnded, killMs);
}

// Sends a signal to the child (SIGTERM when none is given); a kill that throws, because the child has ended, is swallowed.
function signalQuietly(child, signal) {
  try {
    child.kill(signal);
  } catch {
    // the child has already ended or refused the signal
  }
}

// Answers a free local port: listens on port 0 at 127.0.0.1 with node:net, reads the port, closes the server, and answers the port number.
export async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

// Waits for the debug port's /json/version to answer ok at url. Answers {ok: false, reason: 'ended'} when hasEnded() is true,
// {ok: true} when it answers, and {ok: false, reason: 'timeout'} when timeoutMs has passed; polls every pollMs in between.
export async function waitForDebugPort({ url, hasEnded, timeoutMs, pollMs }) {
  const started = Date.now();
  for (;;) {
    if (hasEnded()) return { ok: false, reason: 'ended' };
    if (await answersVersion(url)) return { ok: true };
    if (Date.now() - started > timeoutMs) return { ok: false, reason: 'timeout' };
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
}

// Asks url + /json/version once; a request that fails or does not answer ok counts as not answering.
async function answersVersion(url) {
  try {
    const response = await fetch(url + '/json/version');
    return response.ok;
  } catch {
    return false;
  }
}

// Polls hasEnded every 100 ms for up to ms milliseconds; answers whether it became true.
async function waitFor(hasEnded, ms) {
  const until = Date.now() + ms;
  while (!hasEnded()) {
    if (Date.now() >= until) return false;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return true;
}
