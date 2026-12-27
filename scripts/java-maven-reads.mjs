// The pure readers of the Maven window check (the window row java-maven): they take the texts a window shows and answer the READ lines.
// No file is read here, no process is started and no page is opened.

/**
 * The names of the two Explorer views a Maven folder opens with: the Java Projects view and the Maven view.
 * From packages/vscode-java/package.json lines 154-161 (`contributes.views.explorer`: `name` "Java Projects" and "Maven").
 */
export const MAVEN_VIEW_NAMES = ['Java Projects', 'Maven'];

/**
 * The title of the command that creates a Java project, as the palette search finds it: `jawata Java: Create Java Project`
 * (packages/vscode-java/package.json line 76); the search text is the part after the colon.
 */
export const CREATE_PROJECT_TITLE = 'Create Java Project';

/**
 * The two offers of the welcome page: the walkthrough step that opens a Java project folder and the step that creates one
 * (packages/vscode-java/package.json lines 38 and 52, `contributes.walkthroughs` with the id jawataJava.start).
 */
export const WALKTHROUGH_STEP_TITLES = ['Open a Java project folder', 'Create a Java project'];

/** The file the create command writes at the root of the new folder (packages/vscode-java/src/createProject.ts line 53). */
export const CREATE_PROJECT_FILE = 'pom.xml';

/**
 * The text of the first openLabel of an extension source: the label the open pop-up's accept button carries, as the create command
 * sets it (`openLabel:"Create the project here"`, packages/vscode-java/src/createProjectCommand.ts line 53). Null when there is none.
 *
 * @param {string} extensionSource the text of the built extension file
 * @returns {string | null}
 */
export function openLabelOf(extensionSource) {
  const match = /openLabel:\s*["']([^"']*)["']/.exec(extensionSource);
  return match === null ? null : match[1];
}

/**
 * The centre of the first button whose trimmed text is the label; null when no button has it. The buttons are the objects
 * readDialogButtons of comments-reads.mjs gives: text and the box (x, y, width, height) in page coordinates.
 *
 * @param {{ text: string, x: number, y: number, width: number, height: number }[]} buttons
 * @param {string} label the exact text of the button
 * @returns {{ x: number, y: number } | null}
 */
export function acceptButtonLabelled(buttons, label) {
  const button = buttons.find((b) => b.text.trim() === label);
  return button ? { x: button.x + button.width / 2, y: button.y + button.height / 2 } : null;
}

/**
 * The empty-state offers of the views: one entry per `contributes.viewsWelcome` item of the manifest, with the name of the explorer
 * view the item's `view` id names and its `contents` with each markdown link `[label](command:...)` turned into its label, whitespace
 * runs turned into one space, and trimmed.
 *
 * @param {{ contributes: { views: { explorer: { id: string, name: string }[] }, viewsWelcome: { view: string, contents: string }[] } }} manifest
 * @returns {{ view: string | undefined, text: string }[]}
 */
export function viewWelcomeOffers(manifest) {
  const names = new Map(manifest.contributes.views.explorer.map((view) => [view.id, view.name]));
  return manifest.contributes.viewsWelcome.map((item) => ({
    view: names.get(item.view),
    text: item.contents.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim(),
  }));
}

/**
 * The READ line of the Maven folder's views: ok when the view parts hold every name of MAVEN_VIEW_NAMES; else FAIL naming
 * the missing names and the parts read.
 *
 * @param {{ parts: string[] }} input the trimmed header texts of the page's view parts
 * @returns {string}
 */
export function mavenViewsReading({ parts }) {
  const missing = MAVEN_VIEW_NAMES.filter((name) => !parts.includes(name));
  if (missing.length > 0) {
    return `READ java-maven-views: FAIL the parts lack ${missing.join(', ')}, they are ${parts.join(' | ')}`;
  }
  return 'READ java-maven-views: ok';
}

/**
 * The READ line of the create command: ok when the new folder holds CREATE_PROJECT_FILE and the project's name is shown
 * in a view part or a tab label; else FAIL naming what is missing.
 *
 * @param {{ folderFiles: string[], tabLabels: string[], parts: string[], projectName: string }} input
 * @returns {string}
 */
export function createProjectReading({ folderFiles, tabLabels, parts, projectName }) {
  const missing = [];
  if (!folderFiles.includes(CREATE_PROJECT_FILE)) {
    missing.push(`the folder lacks ${CREATE_PROJECT_FILE}`);
  }
  if (![...parts, ...tabLabels].some((text) => text.includes(projectName))) {
    missing.push(`the project ${projectName} is not shown in the views`);
  }
  if (missing.length > 0) {
    return `READ java-create-project: FAIL ${missing.join('; ')}`;
  }
  return 'READ java-create-project: ok';
}

/**
 * The READ line of the empty-state offers of the views: ok when the page text, with whitespace runs turned into one space, holds the
 * text of every offer; else FAIL naming the views whose offer is missing and the first 160 characters of the collapsed page text.
 *
 * @param {{ pageText: string, offers: { view: string | undefined, text: string }[] }} input
 * @returns {string}
 */
export function welcomeOffersReading({ pageText, offers }) {
  const page = pageText.replace(/\s+/g, ' ').trim();
  const missing = offers.filter((offer) => !page.includes(offer.text));
  if (missing.length > 0) {
    return `READ java-welcome-offers: FAIL the views lack the empty-state text of ${missing.map((offer) => offer.view).join(', ')}, the page reads ${page.slice(0, 160)}`;
  }
  return 'READ java-welcome-offers: ok';
}

/**
 * The launch arguments of one start of the app, with the plugins folder set by its `--plugins=` argument: a copy of args in which the
 * argument that starts with `--plugins=` is replaced by `--plugins=local-dir:<pluginsDir>`; when none has that start, the argument is
 * appended. With pluginsDir null (or an empty string) a plain copy. The app reads only this argument for its plugins folder
 * (node_modules/@theia/plugin-ext/lib/main/node/plugin-cli-contribution.js lines 54-58), so the environment variable is not used.
 *
 * @param {string[]} args the launch arguments
 * @param {string | null} pluginsDir the plugins folder of the run, or null for the arguments as they are
 * @returns {string[]} a new array
 */
export function launchArgumentsWithPlugins(args, pluginsDir) {
  const copy = [...args];
  if (typeof pluginsDir !== 'string' || pluginsDir === '') return copy;
  const value = `--plugins=local-dir:${pluginsDir}`;
  const index = copy.findIndex((arg) => arg.startsWith('--plugins='));
  if (index === -1) copy.push(value);
  else copy[index] = value;
  return copy;
}

/**
 * The absolute path of the java program the setting's command must name: `<javaHome>/bin/java` when javaHome is a non-empty string and
 * exists accepts that file; else the first `<dir>/java` over the `:`-separated directories of pathText that exists accepts; else null.
 * The check takes javaHome from JAVA_HOME and pathText from PATH of its own process, because the app's PATH is the stand-in folder alone.
 *
 * @param {{ javaHome: string | undefined, pathText: string | undefined, exists: (path: string) => boolean }} input
 * @returns {string | null}
 */
export function javaProgramPath({ javaHome, pathText, exists }) {
  if (typeof javaHome === 'string' && javaHome !== '') {
    const fromHome = `${javaHome}/bin/java`;
    if (exists(fromHome)) return fromHome;
  }
  for (const dir of (pathText ?? '').split(':')) {
    if (dir === '') continue;
    const candidate = `${dir}/java`;
    if (exists(candidate)) return candidate;
  }
  return null;
}

/**
 * The folder text typed into the Open pop-up for the create command: the parent folder exactly as given, with trailing slashes removed.
 * The command writes into `<parent>/<artifactId>`, so the pop-up is answered with the parent. A relative parent throws: the pop-up
 * needs an absolute path.
 *
 * @param {string} parent an absolute folder
 * @param {string} projectName the artifact id, only for the message of a refusal
 * @returns {string}
 */
export function pickerAnswerPath(parent, projectName) {
  if (typeof parent !== 'string' || !parent.startsWith('/')) {
    throw new Error(`the parent folder of ${projectName} must be absolute, it is ${parent}`);
  }
  return parent.replace(/\/+$/, '') || '/';
}


/**
 * Empties a scratch folder of the Maven check and creates it when missing. Only an absolute folder under /tmp whose first name
 * starts with `28l-` is accepted; any other folder throws before anything is removed. The file functions are passed in, so
 * the module keeps no import.
 *
 * @param {string} folder the absolute scratch folder, /tmp/28l-.../...
 * @param {{ rmSync: Function, mkdirSync: Function }} fs the removal and creation functions of node:fs
 * @returns {string} the folder
 */
export function emptyFolder(folder, fs) {
  if (!/^\/tmp\/28l-[^/]+(\/.*)?$/.test(folder) || folder.split('/').includes('..')) {
    throw new Error(`refused to empty ${folder}: only a folder under /tmp/28l-<name> is emptied`);
  }
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  return folder;
}

/**
 * The READ line of the removed run (jawata-java left out of the plugins): ok when no Maven view name is among the parts,
 * no welcome offer is in the welcome text, and the palette search found no command; else FAIL naming what still shows.
 *
 * @param {{ parts: string[], welcomeText: string, commandMatches: string[] }} input
 * @returns {string}
 */
export function removedNoneReading({ parts, welcomeText, commandMatches }) {
  const still = [
    ...MAVEN_VIEW_NAMES.filter((name) => parts.includes(name)),
    ...WALKTHROUGH_STEP_TITLES.filter((title) => welcomeText.includes(title)),
    ...commandMatches.map((title) => `the palette command ${title}`),
  ];
  if (still.length > 0) {
    return `READ java-removed-none: FAIL still shows ${still.join(', ')}`;
  }
  return 'READ java-removed-none: ok';
}

/**
 * The READ line of the window's loads check: ok when exactly one Java bridge line (first word ends in java, names the jar, holds the whole word
 * --lsp) is in the process list, the page text holds none of the toast texts, and the app log holds no `Activating plugin 'jawata Java' failed`
 * line; else FAIL naming the first failing condition, cut to 160 characters for the log line.
 *
 * @param {{ processList: string, engineJar: string, pageText: string, appLog: string }} input
 * @returns {string} the READ line
 */
export function mavenLoadsReading({ processList, engineJar, pageText, appLog }) {
  const verdict = (failure) => (failure === null ? 'READ java-maven-loads: ok' : `READ java-maven-loads: FAIL ${failure}`);
  const count = processList
    .split('\n')
    .filter((line) => !line.includes('ps -eo'))
    .filter((line) => line.includes(engineJar) && (line.trim().split(/\s+/)[0] ?? '').endsWith('java') && /(^|\s)--lsp(\s|$)/.test(line)).length;
  if (count !== 1) return verdict(`${count} processes name the engine jar ${engineJar} as the bridge (--lsp)`);
  const toasts = ['Restarting server failed', "couldn't create connection to server", 'server crashed'];
  const page = pageText.toLowerCase();
  const toast = toasts.find((text) => page.includes(text.toLowerCase()));
  if (toast !== undefined) return verdict(`the page shows "${toast}"`);
  const failedLine = appLog.split('\n').find((line) => line.includes("Activating plugin 'jawata Java' failed"));
  if (failedLine !== undefined) return verdict(`the app log has "${failedLine.trim().slice(0, 160)}"`);
  return verdict(null);
}

/**
 * The bytes of one LSP request: the header `Content-Length: <byte length of the body>` and a blank line, then the JSON-RPC body with
 * the id, the method and the params. Written to the engine bridge's stdin.
 *
 * @param {number} id the request id
 * @param {string} method the LSP method
 * @param {unknown} params the method's params
 * @returns {Buffer} the header and the body
 */
export function lspRequestBytes(id, method, params) {
  return lspFrame({ jsonrpc: '2.0', id, method, params });
}

/** The header and the body of one LSP frame, the body as JSON in UTF-8. */
function lspFrame(message) {
  const body = Buffer.from(JSON.stringify(message), 'utf8');
  return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii'), body]);
}

/**
 * The bytes of one LSP notification: the same frame as lspRequestBytes, its body with no id.
 *
 * @param {string} method the LSP method
 * @param {unknown} params the method's params
 * @returns {Buffer} the header and the body
 */
export function lspNotificationBytes(method, params) {
  return lspFrame({ jsonrpc: '2.0', method, params });
}

/**
 * The result of the LSP frame whose id is `id` in the text the bridge wrote to its stdout. Frames follow each other, each with a
 * `Content-Length` header; an incomplete last frame is ignored. Undefined when no complete frame has that id.
 *
 * @param {string | Buffer} stdoutText the bridge's stdout
 * @param {number} id the request id asked for
 * @returns {unknown} the frame's result, or undefined
 */
export function lspAnswerOf(stdoutText, id) {
  const bytes = Buffer.isBuffer(stdoutText) ? stdoutText : Buffer.from(stdoutText, 'utf8');
  let position = 0;
  while (position < bytes.length) {
    const headerEnd = bytes.indexOf('\r\n\r\n', position, 'ascii');
    if (headerEnd === -1) break;
    const lengthMatch = /Content-Length:\s*(\d+)/i.exec(bytes.subarray(position, headerEnd).toString('ascii'));
    if (lengthMatch === null) break;
    const start = headerEnd + 4;
    const end = start + Number(lengthMatch[1]);
    if (end > bytes.length) break;
    let message = null;
    try {
      message = JSON.parse(bytes.subarray(start, end).toString('utf8'));
    } catch {
      message = null;
    }
    if (message !== null && message.id === id) return message.result;
    position = end;
  }
  return undefined;
}

/**
 * The READ line of the engine's workspace/symbol answer for the created project: ok when the symbols hold one named App (or whose
 * name contains App) whose location uri contains `/<projectName>/`; else FAIL naming that there is no answer, or the number of symbols
 * the engine returned and the first name, cut to 160 characters.
 *
 * @param {{ symbols: unknown, projectName: string }} input the symbols of the answer (null or undefined when there is none)
 * @returns {string} the READ line
 */
export function mavenEngineAnswerReading({ symbols, projectName, asks, waitedMs, bridgeStderr, secrets = [] }) {
  const redact = (text) => secrets.reduce((acc, secret) => (secret ? acc.split(secret).join('<redacted>') : acc), text);
  const found = appUnder(symbols, projectName);
  if (found !== undefined) {
    return redact(`READ java-maven-engine-answer: ok ${found.name} ${found.location.uri}`);
  }
  if (!Array.isArray(symbols)) {
    return redact(failLine('READ java-maven-engine-answer: FAIL no answer from the engine to workspace/symbol', { asks, waitedMs, bridgeStderr }));
  }
  const first = String(symbols[0]?.name ?? 'none').slice(0, 160);
  return redact(failLine(`READ java-maven-engine-answer: FAIL the engine answered ${symbols.length} symbols, the first is ${first}, none is App under /${projectName}/`, { asks, waitedMs, bridgeStderr }));
}

/**
 * The first symbol named App (or whose name contains App) whose location uri contains `/<projectName>/`, or undefined.
 *
 * @param {unknown} symbols the symbols of the answer
 * @param {string} projectName the created project's name
 * @returns {{ name: string, location: { uri: string } } | undefined}
 */
function appUnder(symbols, projectName) {
  if (!Array.isArray(symbols)) return undefined;
  return symbols.find((symbol) => typeof symbol?.name === 'string' && symbol.name.includes('App')
    && typeof symbol.location?.uri === 'string' && symbol.location.uri.includes(`/${projectName}/`));
}

/**
 * The FAIL line with, when the counts are given, ` after <asks> asks over <waitedMs> ms`, and, when the bridge's stderr is not blank,
 * a second line with its last 300 characters, newlines turned into spaces.
 *
 * @param {string} base the FAIL line's words
 * @param {{ asks: unknown, waitedMs: unknown, bridgeStderr: unknown }} input
 * @returns {string}
 */
function failLine(base, { asks, waitedMs, bridgeStderr }) {
  const counted = typeof asks === 'number' && typeof waitedMs === 'number' ? ` after ${asks} asks over ${waitedMs} ms` : '';
  const lines = [`${base}${counted}`];
  if (typeof bridgeStderr === 'string' && bridgeStderr.trim() !== '') {
    lines.push(`DIAG java-maven-bridge-stderr: ${bridgeStderr.slice(-300).replace(/\r?\n/g, ' ')}`);
  }
  return lines.join('\n');
}

/**
 * Whether the engine's answer has settled: its symbols hold the created project's App, so a further ask is not needed.
 *
 * @param {{ symbols: unknown, projectName: string }} input
 * @returns {boolean}
 */
export function mavenAnswerSettled({ symbols, projectName }) {
  return appUnder(symbols, projectName) !== undefined;
}

/**
 * Whether the driver asks the engine again: it asks while the elapsed time is below the limit, and waits the interval before each ask.
 *
 * @param {{ elapsedMs: number, limitMs: number, intervalMs: number }} input
 * @returns {{ ask: boolean, waitMs: number }}
 */
export function mavenAsksPlan({ elapsedMs, limitMs, intervalMs }) {
  return { ask: elapsedMs < limitMs, waitMs: intervalMs };
}
