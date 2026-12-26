// Pure readers of the Java window check (java-check.mjs). Each returns `READ <name>: ok` or `READ <name>: FAIL <what was read>`.
// Pure: no page, no file, no process. java-check.mjs reads the window and passes the readings here.

// The verdict line, the same shape as the readers of ux-reads.mjs.
const verdict = (name, failure) => (failure === null ? `READ ${name}: ok` : `READ ${name}: FAIL ${failure}`);

// java-language: the status-bar language mode of the open Hello.java is exactly `Java` (Plain Text is the failure of ledger row 28l-arch-4).
export function languageModeReading({ mode }) {
  return verdict('java-language', mode === 'Java' ? null : `the status-bar language mode is "${mode}", not Java`);
}

// java-view: the view parts hold `Java Projects`.
export function javaViewReading({ parts }) {
  return verdict('java-view', parts.includes('Java Projects') ? null : `the view parts are ${JSON.stringify(parts)}, none is Java Projects`);
}

// java-one-server: exactly one process line of the list (`ps -eo args`, one process per line) holds the engine marker.
export function serverCountReading({ processList, engineMarker }) {
  const count = processList.split('\n').filter((line) => line.includes(engineMarker)).length;
  return verdict('java-one-server', count === 1 ? null : `${count} processes hold the marker "${engineMarker}", not 1`);
}

// java-no-jdtls: no process line runs jdtls or org.eclipse.jdt.ls.
export function noJdtlsReading({ processList }) {
  const first = processList.split('\n').find((line) => /jdtls|org\.eclipse\.jdt\.ls/i.test(line));
  return verdict('java-no-jdtls', first === undefined ? null : `a Java language server runs: "${first}"`);
}

// java-redhat-refused: the deployed plugin ids do not hold the dropped folder id, and at least one id is deployed
// (an empty deployment is not a pass).
export function redhatRefusedReading({ deployedIds, droppedFolderId }) {
  if (deployedIds.length === 0) return verdict('java-redhat-refused', 'no plugin is deployed, so the refusal is not shown');
  if (deployedIds.includes(droppedFolderId)) return verdict('java-redhat-refused', `${droppedFolderId} is deployed`);
  return verdict('java-redhat-refused', null);
}

// The user settings that point the jawata-java extension at a stand-in launcher: its command and the --lsp argument.
export function javaServerSettings(launcherPath) {
  return { 'jawataJava.server': { command: launcherPath, args: ['--lsp'] } };
}

// The text of a stand-in language server: a node script (shebang with the node path) that answers initialize and shutdown
// over Content-Length framed messages on stdin, stays running while stdin is open, and exits 0 on end of input or exit.
export function standInLauncherSource(nodePath) {
  const lines = [
    `#!${nodePath}`,
    "let buffer = '';",
    'const send = (obj) => {',
    '  const body = JSON.stringify(obj);',
    "  process.stdout.write('Content-Length: ' + Buffer.byteLength(body) + '\\r\\n\\r\\n' + body);",
    '};',
    "process.stdin.setEncoding('utf8');",
    "process.stdin.on('data', (chunk) => {",
    '  buffer += chunk;',
    '  for (;;) {',
    "    const head = buffer.indexOf('\\r\\n\\r\\n');",
    '    if (head === -1) return;',
    "    const length = Number(/Content-Length: (\\d+)/i.exec(buffer.slice(0, head))[1]);",
    '    if (buffer.length < head + 4 + length) return;',
    '    const msg = JSON.parse(buffer.slice(head + 4, head + 4 + length));',
    '    buffer = buffer.slice(head + 4 + length);',
    "    if (msg.method === 'initialize') send({ jsonrpc: '2.0', id: msg.id, result: { capabilities: {} } });",
    "    else if (msg.method === 'shutdown') send({ jsonrpc: '2.0', id: msg.id, result: null });",
    "    else if (msg.method === 'exit') process.exit(0);",
    '  }',
    '});',
    "process.stdin.on('end', () => process.exit(0));",
    'setInterval(() => {}, 1000);',
  ];
  return lines.join('\n') + '\n';
}

// java-language, first step: the editor tab labelled with the file name is open. A label is compared trimmed and whole;
// a tab whose label only contains the name does not count. Answers null when the tab is open, the FAIL line otherwise.
export function editorOpenReading({ tabLabels, fileName }) {
  if (tabLabels.some((label) => label.trim() === fileName)) return null;
  return `READ java-language: FAIL the editor tab "${fileName}" did not open, the editor tabs are ${JSON.stringify(tabLabels)}`;
}

// java-sprint-name: the explorer parts hold `Jawata Sprint Manager` and none holds `Jawata Project Manager`.
export function sprintNameReading({ parts }) {
  if (parts.includes('Jawata Project Manager')) return verdict('java-sprint-name', 'the old name Jawata Project Manager is shown');
  return verdict('java-sprint-name', parts.includes('Jawata Sprint Manager') ? null : `the parts are ${JSON.stringify(parts)}, none is Jawata Sprint Manager`);
}
