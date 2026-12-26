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

// java-sprint-name: the explorer parts hold `Jawata Sprint Manager` and none holds `Jawata Project Manager`.
export function sprintNameReading({ parts }) {
  if (parts.includes('Jawata Project Manager')) return verdict('java-sprint-name', 'the old name Jawata Project Manager is shown');
  return verdict('java-sprint-name', parts.includes('Jawata Sprint Manager') ? null : `the parts are ${JSON.stringify(parts)}, none is Jawata Sprint Manager`);
}
