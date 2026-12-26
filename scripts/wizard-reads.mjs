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

// The selector of a wizard section (Wizard.tsx: each part is section.screen-fold).
export const WIZARD_SECTION = 'section.screen-fold';

// Answers the frames of the page in walk order, each once: page.frames() first, then the frame behind every iframe
// handle (contentFrame, skipped when it answers null), then the child frames of each frame in turn.
export async function framesOf(page) {
  const queue = [...page.frames()];
  for (const handle of await page.$$('iframe')) {
    const frame = await handle.contentFrame();
    if (frame) queue.push(frame);
  }
  const seen = new Set();
  const order = [];
  while (queue.length > 0) {
    const frame = queue.shift();
    if (seen.has(frame)) continue;
    seen.add(frame);
    order.push(frame);
    queue.push(...frame.childFrames());
  }
  return order;
}

// Answers true when the frame holds an element of the selector; a frame whose $ throws (detached) holds nothing.
async function frameHolds(frame, selector) {
  try {
    return Boolean(await frame.$(selector));
  } catch {
    return false;
  }
}

// Answers the first frame of the walk that holds an element of the selector, or null.
export async function frameHolding(page, selector) {
  for (const frame of await framesOf(page)) {
    if (await frameHolds(frame, selector)) return frame;
  }
  return null;
}

// Answers the first frame that holds a wizard section, or null.
export async function wizardFrame(page) {
  return frameHolding(page, WIZARD_SECTION);
}

// Answers the url of every frame the walk sees, in walk order, each once.
export async function frameUrls(page) {
  return (await framesOf(page)).map((frame) => frame.url());
}

// Answers the one line that names the frames: FRAMES: <url> <url> ..., or FRAMES: (none) for an empty list.
export function framesLine(urls) {
  return urls.length === 0 ? 'FRAMES: (none)' : `FRAMES: ${urls.join(' ')}`;
}
