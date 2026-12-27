// Pure readers of the profiler window check (profiler-check.mjs). No file, no process: the driver passes the texts in.

/**
 * The Java source of class Loop, the program the check runs under the debugger: a static spin method that does work, and a main that
 * calls it in a loop for about ten seconds, read by System.nanoTime, so that a CPU sample names Loop.spin or Loop.main.
 *
 * @returns {string} the source text
 */
export function loopClassText() {
  return [
    'public class Loop {',
    '  static long spin(long n) {',
    '    long total = 0;',
    '    for (long i = 0; i < n; i++) total += i % 7;',
    '    return total;',
    '  }',
    '',
    '  public static void main(String[] args) {',
    '    long end = System.nanoTime() + 10_000_000_000L;',
    '    while (System.nanoTime() < end) spin(200_000);',
    '  }',
    '}',
    '',
  ].join('\n');
}

/**
 * The READ line of the profile's first row: ok with the row's name when that name contains `Loop.` or `Loop#` (the page writes a method as Loop#spin); else FAIL with the frame text,
 * collapsed on whitespace (also when there are no rows).
 *
 * @param {{ frameText: string, rowNames: string[], failedText: string }} options frameText: the text of the profile frame; rowNames: the method names of the rows, first row first
 * @returns {{ ok: boolean, line: string }}
 */
export function profileRowsReading({ frameText, rowNames }) {
  const collapsed = frameText.replace(/\s+/g, ' ').trim();
  const first = rowNames[0];
  if (first !== undefined && (first.includes('Loop.') || first.includes('Loop#'))) return { ok: true, line: `READ profiler-hottest: ok ${first}` };
  return { ok: false, line: `READ profiler-hottest: FAIL ${collapsed}` };
}

/**
 * The NOT BUILT line of a point that cannot be driven, with the reason.
 *
 * @param {string} why the reason, with the file and line it was read at
 * @returns {string} the NOT BUILT line
 */
export function notBuiltLine(why) {
  return `NOT BUILT: profiler-hottest: ${why}`;
}

/**
 * The PICTURE line of a screenshot taken into the check's folder.
 *
 * @param {string} path the screenshot's path
 * @returns {string} the PICTURE line
 */
export function pictureLine(path) {
  return `PICTURE ${path}`;
}

/**
 * The two lines of a failure that has a window to photograph: the PICTURE line of the screenshot, then the FAIL line of the check with its
 * message. The picture line comes first so that every FAIL line has its picture in front of it.
 *
 * @param {string} message the text after `FAIL profiler-check: `
 * @param {string} picturePath the screenshot's path
 * @returns {string} the two lines joined by a newline
 */
export function failWithPicture(message, picturePath) {
  return `${pictureLine(picturePath)}\nFAIL profiler-check: ${message}`;
}

/**
 * True when the profile frame's text says that no program runs under the jawata debugger (the text of profileHost.ts line 21).
 *
 * @param {string} frameText the text of the profile frame
 * @returns {boolean}
 */
export function noSessionReading(frameText) {
  return frameText.includes('No program of yours is running under the jawata debugger');
}
