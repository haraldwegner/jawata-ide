// The comments reader: builds the five-mark document for the Comments screen check, judges what the screen shows,
// and gives the launch environment of the check through the agent path guard. Reads and runs no file.
import { launchEnvironment } from './agent-path.mjs';
import { framesOf } from './wizard-reads.mjs';

// The marks the five-mark document must show: one comment, two additions, two removals.
export const FIVE_MARKS = { comment: 1, addition: 2, removal: 2 };

const FIRST_SENTENCE = 'The first sentence gets a comment made with the command.';
const OLD_NAME = 'an old name';

export function commentsScreenshotPath() {
  return '/tmp/28l-ide-window-home/comments.png';
}

// Answers the fixture text with one comment after the first sentence, and the old name replaced by a removal and an addition.
export function fiveMarkDocument(fixtureText) {
  return fixtureText
    .replace(FIRST_SENTENCE, `${FIRST_SENTENCE}{>>shorten this<<}`)
    .replace(OLD_NAME, '{--an old name--}{++a new name++}');
}

// Judges the reading of the Comments screen: one line, ok or the reason it is not.
export function commentsVerdict(reading) {
  const { docRead, errorText, comment, addition, removal } = reading;
  let what;
  if (!docRead) {
    what = 'document not shown';
  } else if (errorText) {
    what = `screen error: ${errorText}`;
  } else if (comment !== FIVE_MARKS.comment || addition !== FIVE_MARKS.addition || removal !== FIVE_MARKS.removal) {
    what = `read ${comment} comments, ${addition} additions, ${removal} removals, expected 1, 2, 2`;
  } else {
    return { lines: ['READ comments: ok'], failed: false };
  }
  return { lines: [`READ comments: FAIL ${what}`], failed: true };
}

// Answers the first frame of the walk whose page has a button with the trimmed text, or null. A frame whose evaluate
// throws (detached) is skipped.
export async function frameWithButton(page, text) {
  for (const frame of await framesOf(page)) {
    let holds;
    try {
      holds = await frame.evaluate(
        (wanted) => [...document.querySelectorAll('button')].some((b) => b.innerText.trim() === wanted),
        text,
      );
    } catch {
      continue;
    }
    if (holds) return frame;
  }
  return null;
}

// The launch environment of the comments check: the agent path guard unchanged.
export function commentsLaunchEnvironment(baseEnv, folders) {
  return launchEnvironment(baseEnv, folders);
}
