// The --only argument of the Java command window check (scripts/java-commands-check.mjs).
// Usage: --only=<READ name>[,<READ name>...]
//
// ALL_READ_NAMES lists every READ name the check can print, in print order: the thirteen java-cmd-<short> names (the shorts of
// JAVA_COMMAND_SHORTS in java-commands-reads.mjs), the six java-dap-<request> names, and the three java-setting-* names (java-setting-formatter-profile, java-setting-annotation-processing, java-setting-runtimes).
// parseOnly(argv) reads the --only argument: none gives { ok: true, selected: null } (everything runs); otherwise it gives the
// selected names in ALL_READ_NAMES order, each once, with spaces around a name ignored. An unknown name or an empty value gives
// { ok: false, message }. Node built-ins only; it imports nothing from the driver.

export const ALL_READ_NAMES = [
  'java-cmd-update-project',
  'java-cmd-import-project',
  'java-cmd-compile',
  'java-cmd-build',
  'java-cmd-clean-workspace',
  'java-cmd-add-runtime',
  'java-cmd-source-attach',
  'java-cmd-add-source-path',
  'java-cmd-remove-source-path',
  'java-cmd-list-source-paths',
  'java-cmd-create-module-info',
  'java-cmd-paste',
  'java-cmd-snippets',
  'java-dap-attach',
  'java-dap-pause',
  'java-dap-restart',
  'java-dap-exception-breakpoints',
  'java-dap-function-breakpoints',
  'java-dap-terminate',
  'java-setting-formatter-profile',
  'java-setting-annotation-processing',
  'java-setting-runtimes',
];

const ONLY_PREFIX = '--only=';

/**
 * Reads the --only argument from an argv list.
 * @param {string[]} argv the command-line arguments after the script name
 * @returns {{ok: true, selected: string[] | null} | {ok: false, message: string}}
 */
export function parseOnly(argv) {
  const argument = argv.find((item) => item.startsWith(ONLY_PREFIX));
  if (argument === undefined) return { ok: true, selected: null };
  const names = argument
    .slice(ONLY_PREFIX.length)
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
  if (names.length === 0) return { ok: false, message: '--only needs at least one READ name' };
  for (const name of names) {
    if (!ALL_READ_NAMES.includes(name)) return { ok: false, message: `unknown name ${name}` };
  }
  return { ok: true, selected: ALL_READ_NAMES.filter((name) => names.includes(name)) };
}

// The readings that need another reading driven before them, by short name (the part after java-cmd-): list-source-paths and
// remove-source-path read the source paths that add-source-path adds, so that one is driven first when the selection leaves it out.
// The java-dap-* readings need add-source-path too, through dapPrerequisitesOf below, since the debugger needs the project loaded.
export const PREREQUISITES = {
  'list-source-paths': ['add-source-path'],
  'remove-source-path': ['add-source-path'],
};

// The prerequisite shorts of `short` that the selection does not name (as java-cmd-<short>), in PREREQUISITES order. A run of everything
// (selected null) drives them in print order already, so it answers none; a short with no entry answers none.
export function prerequisitesOf(short, selected) {
  if (selected === null) return [];
  if (!Object.hasOwn(PREREQUISITES, short)) return [];
  return PREREQUISITES[short].filter((prerequisite) => !selected.includes(`java-cmd-${prerequisite}`));
}

// The prerequisites a selection of java-dap-* readings needs: add-source-path, once, unless the selection names it itself. A full run
// (selected null) and a selection with no java-dap-* name answer none.
export function dapPrerequisitesOf(selected) {
  if (selected === null) return [];
  if (!selected.some((name) => name.startsWith('java-dap-'))) return [];
  if (selected.includes('java-cmd-add-source-path')) return [];
  return ['add-source-path'];
}
