// The window driver's folders for one run: a new profile folder and a new HOME folder, made under a parent folder and removed when the run ends.
// Nothing here starts a window; it only makes and removes the two folders, and ends the app with stopApp.
// The folders are removed after the app has ended, so a process still writing into one is given time to finish.
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';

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
  if (hasEnded()) return true;
  child.kill();
  if (await waitFor(hasEnded, termMs)) return true;
  child.kill('SIGKILL');
  return waitFor(hasEnded, killMs);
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
