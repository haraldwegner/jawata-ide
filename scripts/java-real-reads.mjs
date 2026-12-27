// Pure readers of the real-engine Java window check (java-real-check.mjs). Each returns `READ <name>: ok` or `READ <name>: FAIL <what was read>`.
// Pure: no page, no file, no process. java-real-check.mjs reads the window and the process list and passes the readings here.

// The verdict line, the same shape as the readers of java-reads.mjs.
const verdict = (name, failure) => (failure === null ? `READ ${name}: ok` : `READ ${name}: FAIL ${failure}`);

// The first word of a process line, as `ps -eo args` writes it: the program that runs.
const firstWord = (line) => line.trim().split(/\s+/)[0] ?? '';

/**
 * Reads the text of the serve file the studio's live-serve job writes: the engine's address and its key. Answers the two values
 * when both are non-blank strings; else why not, naming the missing field. The why never holds the token's value.
 * The engineUrl is returned as its origin only (scheme, host, port): the engine's --lsp bridge appends /lsp to the address itself.
 *
 * @param {string} text the text of /tmp/c4-live/serve.json
 * @returns {{ ok: true, engineUrl: string, engineToken: string } | { ok: false, why: string }}
 */
export function serveReading(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, why: 'the serve file is not JSON' };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, why: 'the serve file holds no object' };
  }
  const { engineUrl, engineToken } = parsed;
  if (typeof engineUrl !== 'string' || engineUrl.trim() === '') {
    return { ok: false, why: 'the serve file has no engineUrl' };
  }
  if (typeof engineToken !== 'string' || engineToken.trim() === '') {
    return { ok: false, why: 'the serve file has no engineToken' };
  }
  let origin;
  try {
    origin = new URL(engineUrl).origin;
  } catch {
    return { ok: false, why: 'the serve file has an engineUrl that is not an address' };
  }
  if (origin === 'null') {
    return { ok: false, why: 'the serve file has an engineUrl that is not an address' };
  }
  return { ok: true, engineUrl: origin, engineToken };
}

/**
 * java-real-file-open: the editor tab labelled exactly fileName (trimmed, whole text) is among the main editor's tab labels. A label that only
 * contains the name does not count. Otherwise the reading names the tab labels found, so the next run can see what opened instead.
 *
 * @param {{ tabLabels: string[], fileName: string }} options tabLabels: the trimmed tab labels of the main editor area; fileName: the file's name
 * @returns {string} the READ line
 */
export function fileOpenReading({ tabLabels, fileName }) {
  if (tabLabels.some((label) => label.trim() === fileName)) return verdict('java-real-file-open', null);
  return verdict('java-real-file-open', `the editor tab "${fileName}" did not open, the editor tabs are ${JSON.stringify(tabLabels)}`);
}

/**
 * The NOT RUN line of a point that is not taken because the file it needs is not open: it names the point and the reason.
 *
 * @param {string} name the point's name, such as java-real-colours
 * @returns {string} the NOT RUN line
 */
export function notRunLine(name) {
  return `NOT RUN: ${name} (file not open)`;
}

/**
 * The READ line of the debug point's margin reading. ok (`ok line <line>`) when some class attribute of a glyph element holds the whole token
 * codicon-debug-breakpoint, codicon-debug-breakpoint-conditional or codicon-debug-breakpoint-log. Else FAIL, naming the line and the class
 * attributes joined by ` | ` (`(none)` when there are none), cut at 400 characters.
 * @param {{marginClasses: string[], line: number}} input the class attributes of the glyph elements in the margin of the editor line, and the line's 1-based number
 * @returns {{ok: boolean, line: string}} the verdict and its READ line
 */
export function breakpointMarginReading({ marginClasses, line }) {
  const breakpointTokens = ['codicon-debug-breakpoint', 'codicon-debug-breakpoint-conditional', 'codicon-debug-breakpoint-log'];
  const holdsBreakpoint = marginClasses.some((classes) => classes.split(/\s+/).some((token) => breakpointTokens.includes(token)));
  if (holdsBreakpoint) return { ok: true, line: `READ java-real-breakpoint: ok line ${line}` };
  const shown = marginClasses.length === 0 ? '(none)' : marginClasses.join(' | ');
  return { ok: false, line: `READ java-real-breakpoint: FAIL no breakpoint glyph in the margin of line ${line}; classes: ${shown}`.slice(0, 400) };
}

/**
 * The NOT RUN line of a point that did not run because of a reason, such as `no breakpoint`.
 * @param {string} name the point's name, such as java-real-debug
 * @param {string} reason why it did not run
 * @returns {string} the NOT RUN line
 */
export function notRunBecauseLine(name, reason) {
  return `NOT RUN: ${name} (${reason})`;
}

/**
 * The text of the launch.json the Java folder holds, so Start Debugging finds a configuration and does not ask for one. The one
 * configuration is the one the jawata Java extension declares in its package.json (contributes.debuggers, initialConfigurations):
 * type jawata, request launch, the name `jawata Java: run a main class`, with the program given.
 *
 * @param {string} programPath the absolute path of the Java file to run
 * @returns {string} the launch.json text
 */
export function launchConfigurationText(programPath) {
  return JSON.stringify({
    version: '0.2.0',
    configurations: [{ type: 'jawata', request: 'launch', name: 'jawata Java: run a main class', program: programPath }],
  }, null, 2);
}

/**
 * The lines with every usable secret replaced by `<redacted>`: a secret that is not a string, or is empty, is ignored.
 * Used on the DIAG lines so a token never reaches the printed output.
 *
 * @param {string[]} lines
 * @param {unknown[]} secrets
 * @returns {string[]} a new array
 */
export function redactedLines(lines, secrets) {
  const usable = secrets.filter((secret) => typeof secret === 'string' && secret !== '');
  return lines.map((line) => usable.reduce((text, secret) => text.split(secret).join('<redacted>'), line));
}

/**
 * java-real-served: the serve file the live-serve job writes is present and was written less than 600 s before this check started.
 * Exactly 600 s old is a FAIL (the file must be strictly newer than nowMs - 600000).
 *
 * @param {{ exists: boolean, mtimeMs: number, nowMs: number }} options exists: the file is there; mtimeMs: its modification time; nowMs: the check's start
 * @returns {string} the READ line
 */
export function serveFreshReading({ exists, mtimeMs, nowMs }) {
  if (!exists) return verdict('java-real-served', '/tmp/c4-live/serve.json is missing, the live-serve job is not running');
  if (mtimeMs > nowMs - 600000) return verdict('java-real-served', null);
  const seconds = Math.round((nowMs - mtimeMs) / 1000);
  return verdict('java-real-served', `/tmp/c4-live/serve.json is ${seconds} s old (more than 600 s before this check started), it is a stale file`);
}

// The phrases the engine's --lsp bridge writes to its error stream when it cannot reach the resident engine.
const BRIDGE_ERROR_PHRASES = ['no resident named', 'key was refused', 'does not answer', 'closed the event stream'];

/**
 * java-real-bridge: the engine bridge, started for the pre-flight, is still running (exitCode null) and its error stream holds none of the
 * bridge's own refusal phrases. Otherwise the reading names what the bridge said (whitespace collapsed, each secret shown as
 * `<redacted>`, cut to 300 characters), or, when it said nothing, the exit code.
 *
 * @param {{ stderrText: string, exitCode: number | null, secrets: unknown[] }} options
 * @returns {string} the READ line
 */
export function bridgeReading({ stderrText, exitCode, secrets }) {
  const text = stderrText ?? '';
  const refused = BRIDGE_ERROR_PHRASES.some((phrase) => text.includes(phrase));
  if (exitCode === null && !refused) return verdict('java-real-bridge', null);
  if (text.trim() === '') return verdict('java-real-bridge', `the engine bridge ended with exit code ${exitCode} and said nothing`);
  const collapsed = text.replace(/\s+/g, ' ').trim();
  const [shown] = redactedLines([collapsed], secrets);
  return verdict('java-real-bridge', `the engine bridge said: ${shown.slice(0, 300)}`);
}

/**
 * The bytes of one LSP message: the header `Content-Length: <byte length of the body>` and a blank line, then the body, an
 * `initialize` request with id 1 and null processId and rootUri. Written to the bridge's stdin for the pre-flight.
 *
 * @returns {Buffer} the header and the body
 */
export function lspInitializeBytes() {
  const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { processId: null, rootUri: null, capabilities: {} } }), 'utf8');
  return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii'), body]);
}

/**
 * java-real-one-server: exactly one line of the process list (`ps -eo args`, one process per line) is a Java runtime line
 * (its first word ends in java), names the engine jar and holds the whole word --lsp (the engine started as the bridge). The check's
 * own `ps -eo` line is not counted; a non-Java line that only mentions the jar path (an editor holding the file) is not counted either.
 *
 * @param {{ processList: string, engineJar: string }} options
 * @returns {string} the READ line
 */
export function realServerReading({ processList, engineJar }) {
  const count = processList
    .split('\n')
    .filter((line) => !line.includes('ps -eo'))
    .filter((line) => line.includes(engineJar) && firstWord(line).endsWith('java') && /(^|\s)--lsp(\s|$)/.test(line)).length;
  return verdict('java-real-one-server', count === 1 ? null : `${count} processes name the engine jar ${engineJar} as the bridge (--lsp)`);
}

/**
 * java-real-no-jdtls: no process line runs jdtls or org.eclipse.jdt.ls (case-insensitive). The first such line is named, cut to 160 characters.
 *
 * @param {{ processList: string }} options
 * @returns {string} the READ line
 */
export function realNoJdtlsReading({ processList }) {
  const first = processList.split('\n').find((line) => /jdtls|org\.eclipse\.jdt\.ls/i.test(line));
  return verdict('java-real-no-jdtls', first === undefined ? null : first.slice(0, 160));
}

/**
 * java-real-colours: the token Hello and the token args of the first lines of Hello.java have colours that differ. This proves
 * that the editor colours the two tokens differently, which the plain Java syntax colouring of a type name and a parameter does
 * not do alike; it does not prove that the colours come from the engine's semantic tokens (a theme could do the same), and it
 * does not check any other token.
 *
 * @param {{ tokenColours: { text: string, colour: string }[] }} options
 * @returns {string} the READ line
 */
export function realColoursReading({ tokenColours }) {
  const hello = tokenColours.find((t) => t.text === 'Hello');
  const args = tokenColours.find((t) => t.text === 'args');
  if (hello === undefined || args === undefined) {
    return verdict('java-real-colours', `the tokens read are ${JSON.stringify(tokenColours.map((t) => t.text))}, Hello and args are not both among them`);
  }
  if (hello.colour === args.colour) {
    return verdict('java-real-colours', `Hello and args have the same colour ${hello.colour}`);
  }
  return verdict('java-real-colours', null);
}

/**
 * java-real-debug: the debug launch stopped at a breakpoint, and the paused frame text names Hello.
 *
 * @param {{ stopped: boolean, frameText: string }} options
 * @returns {string} the READ line
 */
/**
 * The stop of the debug launch from the panel rows: `stopped` is true when a thread row's text contains `paused on breakpoint` (ignoring case).
 * `frameText` is the first call-stack row text holding `Hello`, else the first call-stack row text, else the empty text.
 * @param {{threadTexts: string[], frameTexts: string[]}} input the text contents of the threads-panel rows and of the call-stack rows
 * @returns {{stopped: boolean, frameText: string}} the stop and the frame text
 */
export function debugStopReading({ threadTexts, frameTexts }) {
  const stopped = threadTexts.some((text) => text.toLowerCase().includes('paused on breakpoint'));
  const hello = frameTexts.find((text) => text.includes('Hello'));
  return { stopped, frameText: hello ?? frameTexts[0] ?? '' };
}

export function realDebugReading({ stopped, frameText }) {
  if (stopped !== true) return verdict('java-real-debug', `the debug launch is not stopped, the frame text is "${frameText.slice(0, 160)}"`);
  if (!/\bHello\b/.test(frameText)) return verdict('java-real-debug', `the paused frame does not name Hello: "${frameText.slice(0, 160)}"`);
  return verdict('java-real-debug', null);
}

/**
 * The absolute path of the java program the engine is started with: `<javaHome>/bin/java` when JAVA_HOME is set and that file
 * exists; else the first `<dir>/java` over the folders of PATH (split at `:`) that exists. Pure: `exists` is the file test.
 *
 * @param {{ javaHome: string | undefined, pathText: string | undefined, exists: (path: string) => boolean }} options
 * @returns {string | null} the absolute java path, or null when no java file exists
 */
export function javaProgramPath({ javaHome, pathText, exists }) {
  if (typeof javaHome === 'string' && javaHome !== '' && exists(`${javaHome}/bin/java`)) return `${javaHome}/bin/java`;
  for (const dir of (pathText ?? '').split(':')) {
    if (dir === '') continue;
    const candidate = `${dir}/java`;
    if (exists(candidate)) return candidate;
  }
  return null;
}

/**
 * The user settings that point the jawata-java extension at the real engine: the given java program (an absolute path, so the
 * app's own PATH is not needed), the engine jar, and --lsp, as launch.ts requires. The engine's --lsp is a bridge to a resident engine,
 * so the env carries the address and the key of that engine (JAWATA_URL, JAWATA_KEY); neither goes into the args.
 *
 * @param {string} jar the engine jar path
 * @param {string} javaPath the absolute path of the java program
 * @param {{ engineUrl: string, engineToken: string }} serve the resident engine's address and key, from serveReading
 * @returns {{ 'jawataJava.server': { command: string, args: string[], env: { JAWATA_URL: string, JAWATA_KEY: string } } }} the settings
 */
export function realServerSettings(jar, javaPath, serve) {
  return {
    'jawataJava.server': {
      command: javaPath,
      args: ['-jar', jar, '--lsp'],
      env: { JAWATA_URL: serve.engineUrl, JAWATA_KEY: serve.engineToken },
    },
  };
}
