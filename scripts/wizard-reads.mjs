// The wizard reader: judges the six parts of the jawata-chat wizard as read from its page.
// Reads nothing itself; it judges the part list the driver read, and wraps the launch environment of agent-path.mjs.
import { launchEnvironment } from './agent-path.mjs';

export const WIZARD_PARTS = ['jawata', 'Java', 'Agent programs', 'Licensing', 'Languages', 'Defaults'];
export const WIZARD_COMMAND_LABEL = 'Agents and languages';

export function wizardScreenshotPath() {
  return '/tmp/28l-ide-window-home/wizard.png';
}

// parts: [{heading, error, bodyText}] in page order. Answers {lines, failed}, one line per name of WIZARD_PARTS.
export function wizardVerdict(parts) {
  const pageIndex = new Map();
  parts.forEach((p, i) => {
    if (!pageIndex.has(p.heading)) pageIndex.set(p.heading, i);
  });
  const lines = [];
  let failed = false;
  let lastIndex = -1;
  for (const name of WIZARD_PARTS) {
    const at = pageIndex.get(name);
    let verdict;
    if (at === undefined) {
      verdict = 'FAIL heading not read';
    } else if (at < lastIndex) {
      verdict = 'FAIL out of order';
    } else {
      lastIndex = at;
      verdict = judgePart(name, parts[at]);
    }
    if (verdict.startsWith('FAIL')) failed = true;
    lines.push(`READ wizard ${name}: ${verdict}`);
  }
  return { lines, failed };
}

function judgePart(name, part) {
  const error = part.error || '';
  if (name === 'jawata') return 'ok';
  if (error !== '') {
    const prefix = `${name}: `;
    if (!error.startsWith(prefix)) return `FAIL failure text of another part: ${error}`;
    if (error.length > prefix.length) return 'ok';
    return 'FAIL shows neither its failure text nor content';
  }
  if (part.bodyText && part.bodyText !== '') return 'ok';
  return 'FAIL shows neither its failure text nor content';
}

// The launch environment of the wizard check: launchEnvironment of agent-path.mjs, unchanged.
export function wizardLaunchEnvironment(baseEnv, folders) {
  return launchEnvironment(baseEnv, folders);
}
