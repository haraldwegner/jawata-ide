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

export function failureScreenshotPath() {
  return '/tmp/28l-ide-window-home/comments-fail.png';
}

// Read from Theia view-container.js (lines 883, 905, 949): a part node, its title bar and the folded class.
// Settled at the first window run: these selectors are read, not yet seen in a window.
const PART_SELECTOR = '.part';
const PART_TITLE_SELECTOR = '.theia-view-container-part-title';
const COLLAPSED_CLASS = 'collapsed';
const SCREENS_TITLE = 'jawata screens';
const TEXT_LIMIT = 120;
const LABEL_LIMIT = 8;

// One line of a frame: its url, its text (line breaks as one space, cut to 120 characters) and its button labels.
export async function pageLine(frame) {
  let text;
  let labels;
  try {
    ({ text, labels } = await frame.evaluate(() => ({
      text: document.body ? document.body.innerText : '',
      labels: [...document.querySelectorAll('button')]
        .map((b) => b.innerText.trim())
        .filter((t) => t !== ''),
    })));
  } catch {
    return `PAGE: ${frame.url()} | <unreadable> | (none)`;
  }
  const shown = text.replace(/\r\n|\r|\n/g, ' ').slice(0, TEXT_LIMIT);
  const shownLabels = labels.length === 0 ? '(none)' : labels.slice(0, LABEL_LIMIT).join(', ');
  return `PAGE: ${frame.url()} | ${shown} | ${shownLabels}`;
}

// One line per frame of the walk, in walk order.
export async function pageLines(page) {
  const lines = [];
  for (const frame of await framesOf(page)) {
    lines.push(await pageLine(frame));
  }
  return lines;
}

// What to do with the Screens view: click it when it is folded, nothing when it is open, absent when there is none.
export function screensViewAction(state) {
  if (!state.found) return 'absent';
  return state.collapsed ? 'click' : 'none';
}

// Reads the Screens view state in the top page with one evaluate; clicks its title with one more when it is folded.
export async function unfoldScreensView(page) {
  const state = await page.evaluate(
    (partSel, titleSel, folded, wanted) => {
      const part = [...document.querySelectorAll(partSel)].find((p) => {
        const title = p.querySelector(titleSel);
        return title !== null && title.textContent.toLowerCase().includes(wanted);
      });
      return {
        found: part !== undefined,
        collapsed: part !== undefined && part.classList.contains(folded),
      };
    },
    PART_SELECTOR,
    PART_TITLE_SELECTOR,
    COLLAPSED_CLASS,
    SCREENS_TITLE,
  );
  const action = screensViewAction(state);
  if (action === 'click') {
    await page.evaluate(
      (partSel, titleSel, wanted) => {
        const part = [...document.querySelectorAll(partSel)].find((p) => {
          const title = p.querySelector(titleSel);
          return title !== null && title.textContent.toLowerCase().includes(wanted);
        });
        if (part) part.querySelector(titleSel).click();
      },
      PART_SELECTOR,
      PART_TITLE_SELECTOR,
      SCREENS_TITLE,
    );
  }
  return action;
}
