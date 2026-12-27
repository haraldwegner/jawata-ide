// The pure readers of the Java command window check. Each reader takes sample values and answers one line of the check's output.

/** The twelve Java commands the window check reads, by their short name and their command id. */
export const JAVA_COMMAND_SHORTS = [
  { short: 'update-project', id: 'java.projectConfiguration.update' },
  { short: 'import-project', id: 'java.project.import.command' },
  { short: 'compile', id: 'java.workspace.compile' },
  { short: 'build', id: 'java.project.build' },
  { short: 'clean-workspace', id: 'java.clean.workspace' },
  { short: 'add-runtime', id: 'java.runtimes.add' },
  { short: 'source-attach', id: 'java.project.updateSourceAttachment.command' },
  { short: 'add-source-path', id: 'java.project.addToSourcePath.command' },
  { short: 'remove-source-path', id: 'java.project.removeFromSourcePath.command' },
  { short: 'list-source-paths', id: 'java.project.listSourcePaths.command' },
  { short: 'create-module-info', id: 'java.project.createModuleInfo.command' },
  { short: 'paste', id: 'java.action.filesExplorerPasteAction' },
];

/** The toast text each command shows after it runs, without the `jawata Java: ` prefix. Only the commands whose toast is fixed text in the sources have one. */
export const TOAST_TEXT = {
  'source-attach': 'jawata.project.updateSourceAttachment done',
  'add-source-path': 'jawata.project.addToSourcePath done',
  'remove-source-path': 'jawata.project.removeFromSourcePath done',
  'list-source-paths': 'the source paths are in the log',
  'create-module-info': 'jawata.project.createModuleInfo done',
};

/** Cuts a FAIL detail to 160 characters after hiding the value of any token, key, secret or password. */
function failDetail(text) {
  return String(text).replace(/\b(token|key|secret|password)=\S*/gi, '$1=<redacted>').slice(0, 160);
}

/** One line for a command: `READ java-cmd-<short>: ok <detail>` or `READ java-cmd-<short>: FAIL <detail>`. */
export function cmdLine({ short, ok, detail }) {
  return ok ? `READ java-cmd-${short}: ok ${detail}` : `READ java-cmd-${short}: FAIL ${failDetail(detail)}`;
}

/** One line for a debugger request: `READ java-dap-<request>: ok <detail>` or FAIL. */
export function dapLine({ request, ok, detail }) {
  return ok ? `READ java-dap-${request}: ok ${detail}` : `READ java-dap-${request}: FAIL ${failDetail(detail)}`;
}

/** `NOT BUILT: <name>: <why>`. */
export function notBuiltLine({ name, why }) {
  return `NOT BUILT: ${name}: ${why}`;
}

/** `NOT BUILT: <request>: no UI control` for a debugger request. */
export function notBuiltDebugLine(request) {
  return `NOT BUILT: ${request}: no UI control`;
}

/** The fixed NOT BUILT line of one of the three settings. */
export function settingNotBuiltLine(name) {
  return `NOT BUILT: ${name}: waits for the engine route`;
}

/**
 * The command table of a manifest, read against the built extension's text: one row per Java command, with its title from the
 * manifest (null when the manifest does not list it) and the list of ids that are missing from the manifest or from the built text.
 */
export function commandTable({ manifest, built }) {
  const listed = manifest?.contributes?.commands ?? [];
  const rows = JAVA_COMMAND_SHORTS.map(({ short, id }) => {
    const entry = listed.find(c => c.command === id);
    return { short, id, title: entry?.title ?? null };
  });
  const missing = rows.filter(r => r.title === null || !built.includes(r.id)).map(r => r.id);
  return { rows, missing };
}

/** The palette reading of one command: ok when the palette rows offer its title, FAIL with the rows seen otherwise. */
export function paletteReading({ short, title, rows }) {
  if (rows.includes(title)) {
    return `READ java-cmd-${short}: ok offered in the palette`;
  }
  return `READ java-cmd-${short}: FAIL the palette does not offer ${title}; rows: ${rows.join(' | ')}`;
}

/**
 * The toast reading of one command: ok when the page shows the expected toast, FAIL with the toast drawn or no toast,
 * and null for a command that has no fixed toast text in the sources.
 */
export function toastReading({ short, page }) {
  const expected = TOAST_TEXT[short];
  if (expected === undefined) {
    return null;
  }
  const expectedLine = `jawata Java: ${expected}`;
  if (page.includes(expectedLine)) {
    return `READ java-cmd-${short}: ok the toast ${expectedLine}`;
  }
  const drawn = page.match(/jawata Java: [^\n]*/);
  if (drawn === null) {
    return `READ java-cmd-${short}: FAIL no toast`;
  }
  return `READ java-cmd-${short}: FAIL the toast drawn is ${drawn[0]}; expected ${expectedLine}`;
}

/** The module-info reading: ok when module-info.java exists and declares a module, FAIL naming what is missing otherwise. */
export function moduleInfoReading({ files, moduleText }) {
  if (!files.includes('module-info.java')) {
    return 'READ java-cmd-create-module-info: FAIL module-info.java is missing';
  }
  if (!/\bmodule\s+[\w.]+\s*\{/.test(moduleText)) {
    return 'READ java-cmd-create-module-info: FAIL no module declaration in module-info.java';
  }
  return 'READ java-cmd-create-module-info: ok module-info.java has a module declaration';
}

/** The paste reading: ok when the package line changes from another package to the target, FAIL quoting the package line seen after the paste otherwise. */
export function pasteReading({ before, after, targetPackage }) {
  const packageOf = text => text.match(/^package\s+([\w.]+);/m);
  const beforeLine = packageOf(before);
  const afterLine = packageOf(after);
  const beforePkg = beforeLine ? beforeLine[1] : null;
  const afterPkg = afterLine ? afterLine[1] : null;
  if (afterPkg === targetPackage && beforePkg !== targetPackage) {
    return `READ java-cmd-paste: ok the package line went from ${beforePkg} to ${afterPkg}`;
  }
  const seen = afterLine ? afterLine[0] : 'no package line';
  return `READ java-cmd-paste: FAIL the package line after the paste is "${seen}", not package ${targetPackage}`;
}

/** The snippet reading: finds the snippet whose prefix is the typed text, then ok when the suggestion widget offers its name. */
export function snippetReading({ snippets, typed, widgetTexts }) {
  const found = Object.entries(snippets).find(([, s]) => [].concat(s.prefix).includes(typed));
  if (found === undefined) {
    return `READ java-snippet-${typed}: FAIL no snippet has the prefix ${typed}`;
  }
  const [name] = found;
  if (widgetTexts.some(t => t.includes(name))) {
    return `READ java-snippet-${typed}: ok the widget offers snippet ${name} for ${typed}`;
  }
  return `READ java-snippet-${typed}: FAIL the suggestion widget offers ${widgetTexts.join(' | ')}`;
}

/** The runtime reading: ok when the settings text holds the runtime entry, FAIL otherwise. */
export function runtimeReading({ settingsText, name, path }) {
  const list = JSON.parse(settingsText)['jawataJava.runtimes'] ?? [];
  if (list.some(r => r.name === name && r.path === path)) {
    return `READ java-cmd-add-runtime: ok jawataJava.runtimes holds ${name}: ${path}`;
  }
  return `READ java-cmd-add-runtime: FAIL jawataJava.runtimes does not hold ${name}: ${path}`;
}

/** The end index of the balanced JSON object that starts at `start`, string literals respected; -1 when it never closes. */
function balancedObjectEnd(text, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
    } else if (c === '{') {
      depth++;
    } else if (c === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * The source-path list reading: the logText is the page text of the Output panel and holds other braces,
 * so each '{' is tried as the start of a balanced JSON object; the first parsed object with a sourcePaths array is the answer.
 * It is ok when it is ok and an entry names the folder, as a string or as a row object whose path is the folder.
 */
export function sourcePathReading({ logText: rawText, folder }) {
  // The Output panel draws a space as a no-break space: every one is a plain space before the text is read.
  const logText = rawText.replace(/\u00A0/g, ' ');
  let answer = null;
  for (let start = logText.indexOf('{'); start !== -1 && answer === null; start = logText.indexOf('{', start + 1)) {
    const end = balancedObjectEnd(logText, start);
    if (end === -1) continue;
    try {
      const parsed = JSON.parse(logText.slice(start, end + 1));
      if (parsed !== null && Array.isArray(parsed.sourcePaths)) answer = parsed;
    } catch {
      // not a JSON object starting here; try the next brace
    }
  }
  const names = entry => entry === folder || (entry !== null && typeof entry === 'object' && entry.path === folder);
  if (answer !== null && answer.ok === true && answer.sourcePaths.some(names)) {
    return `READ java-cmd-list-source-paths: ok the source paths include ${folder}`;
  }
  // The Output panel shows only the lines in view, so the answer may be cut at its top: then a row of sourcePaths that names the folder
  // and stands before the first libraries after it is the answer's naming of the folder.
  // A wrapped path has its newlines inside the string, so the fallback reads the text with all whitespace removed.
  const compact = logText.replace(/\s+/g, '');
  const at = answer === null ? compact.indexOf('"sourcePaths"') : -1;
  const libraries = at === -1 ? -1 : compact.indexOf('"libraries"', at);
  const top = at === -1 ? '' : compact.slice(at, libraries === -1 ? undefined : libraries);
  if (top.includes(`"path":${JSON.stringify(folder)}`)) {
    return `READ java-cmd-list-source-paths: ok the source paths include ${folder}`;
  }
  return `READ java-cmd-list-source-paths: FAIL the answer does not name ${folder}`;
}

/** The list reading from the engine's own answer: ok when one row of its sourcePaths names the folder, absolute or project-relative; FAIL otherwise, naming the rows. */
export function sourcePathsAnswerReading({ answer, folder, projectRoot }) {
  if (answer === undefined || answer === null) {
    return cmdLine({ short: 'list-source-paths', ok: false, detail: 'no engine answer' });
  }
  if (answer.ok !== true) {
    return cmdLine({ short: 'list-source-paths', ok: false, detail: `the engine refused: ${answer.message}` });
  }
  const trimmed = path => path.replace(/\/+$/, '');
  const relative = projectRoot && folder.startsWith(`${projectRoot}/`) ? folder.slice(projectRoot.length + 1) : null;
  const rows = Array.isArray(answer.sourcePaths) ? answer.sourcePaths : [];
  const paths = rows
    .map(row => (row !== null && typeof row === 'object' && typeof row.path === 'string' ? row.path : null))
    .filter(path => path !== null);
  const named = paths.some(path => trimmed(path) === folder || (relative !== null && trimmed(path) === relative));
  if (named) {
    return `READ java-cmd-list-source-paths: ok the source paths include ${folder}`;
  }
  const rowsText = paths.length ? paths.join(', ') : '(none)';
  const redacted = rowsText.replace(/\b(token|key|secret|password)=\S*/gi, '$1=<redacted>').slice(0, 600);
  return `READ java-cmd-list-source-paths: FAIL the engine's source paths do not name ${folder}; rows: ${redacted}`;
}

/** The debugger reading: NOT BUILT when no control was found, ok when the effect was seen with no error, FAIL quoting the error otherwise. */
export function debuggerReading({ request, controlFound, effectSeen, errorText, effect }) {
  if (!controlFound) {
    return notBuiltDebugLine(request);
  }
  if (effectSeen && !errorText) {
    return dapLine({ request, ok: true, detail: effect });
  }
  return dapLine({ request, ok: false, detail: errorText || 'the effect was not seen' });
}

/**
 * The symbols reading: ok when the engine's answer lists the class, FAIL quoting the names the answer holds otherwise,
 * and FAIL with `no engine answer` when the answer is undefined.
 */
export function symbolsReading({ short, symbols, className, why }) {
  if (symbols === undefined) {
    return cmdLine({ short, ok: false, detail: 'no engine answer' });
  }
  if (symbols.some(s => s === className || (s && s.name === className))) {
    return cmdLine({ short, ok: true, detail: `the engine lists ${className} (${why})` });
  }
  const names = symbols.map(s => (typeof s === 'string' ? s : (s && s.name) || '?'));
  return cmdLine({ short, ok: false, detail: `the engine's answer lists no ${className}: ${names.join(', ')}` });
}

const NEW_TOAST_PREFIX = 'jawata Java: ';

/**
 * The toast lines of the page after a command that start with the toast prefix and are not on the page before it:
 * each line of before cancels one equal line of after, so a toast drawn earlier is not read again.
 *
 * @param {{ before: string, after: string }} input the page texts before and after the command
 * @returns {string[]} the new toast lines, trimmed, in order
 */
export function newToastLines({ before, after }) {
  const cancel = before.split('\n').map(line => line.trim());
  const lines = [];
  for (const raw of after.split('\n')) {
    const line = raw.trim();
    if (!line.startsWith(NEW_TOAST_PREFIX)) continue;
    const at = cancel.indexOf(line);
    if (at !== -1) {
      cancel.splice(at, 1);
      continue;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Waits for a new toast on the page: reads the page text, answers the new toast lines joined by a newline as soon as
 * there are some, and otherwise sleeps pollMs and reads again until limitMs has passed; answers the empty string then.
 *
 * @param {{ read: () => Promise<string>, before: string, sleep: (ms: number) => Promise<void>, pollMs: number, limitMs: number, now?: () => number }} input
 * @returns {Promise<string>} the new toast lines joined by a newline, or the empty string when none came in time
 */
export async function waitForNewToast({ read, before, sleep, pollMs, limitMs, now = Date.now }) {
  const start = now();
  for (;;) {
    const found = newToastLines({ before, after: await read() });
    if (found.length > 0) return found.join('\n');
    if (now() - start >= limitMs) return '';
    await sleep(pollMs);
  }
}

/**
 * The bridge restart reading: ok when a process id after the command is new and the first id before it is gone,
 * FAIL when no process runs after the command or no id after it is new.
 */
export function bridgeRestartReading({ short, before, after }) {
  if (after.length === 0) {
    return cmdLine({ short, ok: false, detail: 'no bridge process after the command' });
  }
  const fresh = after.find(id => !before.includes(id));
  if (fresh === undefined) {
    return cmdLine({ short, ok: false, detail: `the language bridge was not restarted: pids ${after.join(', ')}` });
  }
  return cmdLine({ short, ok: true, detail: `the language bridge restarted: pid ${before[0]} gone, pid ${fresh} started` });
}

/**
 * The error toast reading: FAIL quoting the line of the page when it holds the editor's not-found error for the command, ok otherwise.
 * The two texts are the message the command registry and the contributed-command wrapper draw:
 *   `command '<id>' not found` (plugin-contribution-handler.js line 406, as `command '${command.id}' not found`);
 *   `Safe command with handle <handle> not found` (command-registry.js line 190, as `Safe command with handle ${handle} not found`).
 */
export function errorToastReading({ short, bodyText, commandId }) {
  const notFound = line => line === `command '${commandId}' not found` || /^Safe command with handle \S+ not found$/.test(line);
  const error = bodyText.split('\n').find(notFound);
  if (error !== undefined) {
    return cmdLine({ short, ok: false, detail: error });
  }
  return cmdLine({ short, ok: true, detail: 'the command ran and the page shows no error (the page draws no answer for this command)' });
}
