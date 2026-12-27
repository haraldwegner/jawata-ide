// Pure readers of the real-engine Java window check (java-real-check.mjs). Each returns `READ <name>: ok` or `READ <name>: FAIL <what was read>`.
// Pure: no page, no file, no process. java-real-check.mjs reads the window and the process list and passes the readings here.

// The verdict line, the same shape as the readers of java-reads.mjs.
const verdict = (name, failure) => (failure === null ? `READ ${name}: ok` : `READ ${name}: FAIL ${failure}`);

// The first word of a process line, as `ps -eo args` writes it: the program that runs.
const firstWord = (line) => line.trim().split(/\s+/)[0] ?? '';

/**
 * java-real-one-server: exactly one line of the process list (`ps -eo args`, one process per line) is a Java runtime line
 * (its first word ends in java) and names the engine jar. The check's own `ps -eo` line is not counted; a non-Java line that
 * only mentions the jar path (an editor holding the file) is not counted either.
 *
 * @param {{ processList: string, engineJar: string }} options
 * @returns {string} the READ line
 */
export function realServerReading({ processList, engineJar }) {
  const count = processList
    .split('\n')
    .filter((line) => !line.includes('ps -eo'))
    .filter((line) => line.includes(engineJar) && firstWord(line).endsWith('java')).length;
  return verdict('java-real-one-server', count === 1 ? null : `${count} processes name the engine jar ${engineJar}`);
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
 * app's own PATH is not needed), the engine jar, and --lsp, as launch.ts requires.
 *
 * @param {string} jar the engine jar path
 * @param {string} javaPath the absolute path of the java program
 * @returns {{ 'jawataJava.server': { command: string, args: string[] } }} the settings object
 */
export function realServerSettings(jar, javaPath) {
  return { 'jawataJava.server': { command: javaPath, args: ['-jar', jar, '--lsp'] } };
}
