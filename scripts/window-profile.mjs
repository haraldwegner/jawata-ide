// The window driver's folders for one run: a new profile folder and a new HOME folder, made under a parent folder and removed when the run ends.
// Nothing here starts a window; it only makes and removes the two folders.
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
export function removeRunFolders(folders) {
  for (const folder of [folders.profile, folders.home]) {
    rmSync(folder, { recursive: true, force: true });
  }
}
