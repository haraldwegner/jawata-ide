// Pure readers of the adapter second-host window check (adapter-second-host-check.mjs). No file, no process: the driver writes the
// throwaway extension it gets from throwawayExtensionFiles and reads the result file's text through resultFileReading.
import { adapterReading } from './s10p-reads.mjs';

/**
 * The two files of the throwaway extension the driver writes under /tmp: a package.json that names ./extension.js as its main and
 * activates on `*`, and an extension.js that runs the conformance suite with mocha (TDD ui) and writes the result file as JSON
 * `{ passes, failures }`. The paths are written in as JSON strings, so no other path is named.
 *
 * @param {{ suitePath: string, mochaPath: string, resultPath: string }} paths the compiled suite file, the mocha package folder, the result file
 * @returns {{ packageJson: string, extensionJs: string }} the texts of the two files
 */
export function throwawayExtensionFiles({ suitePath, mochaPath, resultPath }) {
  const packageJson = JSON.stringify({
    name: 'jawata-adapter-second-host',
    version: '0.0.1',
    publisher: 'jawata',
    main: './extension.js',
    engines: { vscode: '^1.80.0' },
    activationEvents: ['*'],
  }, null, 2);
  const extensionJs = [
    "const fs = require('fs');",
    `const SUITE = ${JSON.stringify(suitePath)};`,
    `const MOCHA = ${JSON.stringify(mochaPath)};`,
    `const RESULT = ${JSON.stringify(resultPath)};`,
    'function report(data) { fs.writeFileSync(RESULT, JSON.stringify(data)); }',
    'exports.activate = () => {',
    '  let passes = 0;',
    '  const failures = [];',
    '  try {',
    '    const Mocha = require(MOCHA);',
    "    const mocha = new Mocha({ ui: 'tdd', timeout: 30000 });",
    '    mocha.addFile(SUITE);',
    '    const runner = mocha.run(() => report({ passes, failures }));',
    "    runner.on('pass', () => { passes += 1; });",
    "    runner.on('fail', (test) => { failures.push(test.title); });",
    '  } catch (error) {',
    '    report({ passes: 0, failures: [`the suite did not load: ${error && error.message}`] });',
    '  }',
    '};',
    '',
  ].join('\n');
  return { packageJson, extensionJs };
}

/**
 * The reading of the result file's text (written by the throwaway extension's extension.js): `{ passes, failures }`, where failures
 * are the titles of the failing tests. A text that is not JSON gives a reason instead. The suite's output lines (`N passing`,
 * `N failing`) are built from the counts so that adapterReading of s10p-reads.mjs reads them.
 *
 * @param {string} text the text of the result file
 * @returns {{ why: string | null, passes: number, failures: string[], suiteOutput: string }}
 */
export function resultFileReading(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { why: 'the result file is not JSON', passes: 0, failures: [], suiteOutput: '' };
  }
  const passes = Number.isInteger(parsed?.passes) ? parsed.passes : 0;
  const failures = Array.isArray(parsed?.failures) ? parsed.failures.map(String) : [];
  const failingLines = failures.length > 0 ? [`  ${failures.length} failing`, ...failures.map((title, i) => `  ${i + 1}) ${title}`)] : [];
  const suiteOutput = [`  ${passes} passing`, ...failingLines].join('\n');
  return { why: null, passes, failures, suiteOutput };
}

/**
 * The READ line of the adapter reading: FAIL with the reason when the result file was not JSON; FAIL naming the first failing test;
 * FAIL with adapterReading's reason when the output holds no pass line; else ok with the pass count.
 *
 * @param {{ why: string | null, passes: number, failures: string[], suiteOutput: string }} reading from resultFileReading
 * @returns {string} the READ line
 */
export function adapterLine(reading) {
  if (reading.why) return `READ adapter-second-host: FAIL ${reading.why}`;
  if (reading.failures.length > 0) return `READ adapter-second-host: FAIL ${reading.failures[0]}`;
  const verdict = adapterReading({ suiteOutput: reading.suiteOutput });
  if (verdict.includes(': FAIL ')) return verdict;
  return `READ adapter-second-host: ok ${reading.passes} passing`;
}
