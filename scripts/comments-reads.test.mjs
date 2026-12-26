// Tests of the comments reader: the five-mark document, the verdict of the Comments screen, and the launch environment.
// Every test makes its folders under /tmp and removes them; none reads process.env.PATH or runs a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  FIVE_MARKS,
  fiveMarkDocument,
  commentsVerdict,
  commentsLaunchEnvironment,
  isTraceText,
  traceReport,
} from './comments-reads.mjs';
import { makeStandInPath } from './agent-path.mjs';

// The fixture text, word for word, as read from the chat's callouts.md fixture.
const FIXTURE = [
  '# Callout fixture',
  '',
  'The first sentence gets a comment made with the command.',
  '',
  'The second sentence has an old name that gets a change suggested with the command.',
  '',
  'An addition typed {++by hand++} here and a removal {--typed by hand--} there.',
  '',
  '```',
  '{>>a mark inside code stays text<<}',
  '```',
].join('\n');

// The three regexes of comments-model.ts lines 38-42, copied here.
const COMMENT = /\{>>((?:(?!\n[ \t\r]*\n)[\s\S])*?)<<\}/g;
const ADDITION = /\{\+\+((?:(?!\n[ \t\r]*\n)[\s\S])*?)\+\+\}/g;
const REMOVAL = /\{--((?:(?!\n[ \t\r]*\n)[\s\S])*?)--\}/g;

// The chat's comments.test.mjs strips fenced blocks before counting; this test does the same.
function countOutsideFences(text) {
  const outside = text.replace(/```[\s\S]*?```/g, '');
  return {
    comment: [...outside.matchAll(COMMENT)].length,
    addition: [...outside.matchAll(ADDITION)].length,
    removal: [...outside.matchAll(REMOVAL)].length,
  };
}

test('fiveMarkDocument of the fixture holds exactly 1 comment, 2 additions and 2 removals outside the fence', () => {
  const counts = countOutsideFences(fiveMarkDocument(FIXTURE));
  assert.deepEqual(counts, FIVE_MARKS);
});

test('commentsVerdict of counts 1, 2, 2 with no error and the document shown gives the one ok line and failed false', () => {
  const verdict = commentsVerdict({ docRead: true, errorText: '', comment: 1, addition: 2, removal: 2 });
  assert.deepEqual(verdict.lines, ['READ comments: ok']);
  assert.equal(verdict.failed, false);
});

test('commentsVerdict of counts 1, 1, 2 gives the expected-counts FAIL line and failed true', () => {
  const verdict = commentsVerdict({ docRead: true, errorText: '', comment: 1, addition: 1, removal: 2 });
  assert.deepEqual(verdict.lines, ['READ comments: FAIL read 1 comments, 1 additions, 2 removals, expected 1, 2, 2']);
  assert.equal(verdict.failed, true);
});

test('commentsVerdict with an errorText gives the screen error FAIL line', () => {
  const verdict = commentsVerdict({ docRead: true, errorText: 'Could not read /x: no', comment: 0, addition: 0, removal: 0 });
  assert.deepEqual(verdict.lines, ['READ comments: FAIL screen error: Could not read /x: no']);
  assert.equal(verdict.failed, true);
});

test('commentsVerdict with docRead false gives the document not shown FAIL line', () => {
  const verdict = commentsVerdict({ docRead: false, errorText: '', comment: 0, addition: 0, removal: 0 });
  assert.deepEqual(verdict.lines, ['READ comments: FAIL document not shown']);
  assert.equal(verdict.failed, true);
});

test('commentsLaunchEnvironment throws naming the path when the stand-in folder holds a real claude file', () => {
  const root = mkdtempSync('/tmp/comments-real-');
  try {
    const standIn = join(root, 'standin-bin');
    mkdirSync(standIn, { recursive: true });
    const realFile = join(standIn, 'claude');
    writeFileSync(realFile, '');
    const folders = { home: join(root, 'home'), standIn };
    assert.throws(
      () => commentsLaunchEnvironment({ PATH: '/usr/bin' }, folders),
      (err) => err.message.includes(realFile),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('commentsLaunchEnvironment with the folder of makeStandInPath answers PATH equal to that folder alone and HOME equal to folders.home', () => {
  const root = mkdtempSync('/tmp/comments-ok-');
  try {
    const home = join(root, 'home');
    mkdirSync(home, { recursive: true });
    const standIn = makeStandInPath(root);
    const env = commentsLaunchEnvironment({ PATH: '/usr/bin' }, { home, standIn });
    assert.equal(env.PATH, standIn);
    assert.equal(env.HOME, home);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Stand-in frame: url, $ (no element), evaluate answers the given value (or a function of fn and argument), childFrames.
function stubFrame(url, evaluateAnswer, children = []) {
  return {
    url: () => url,
    $: async () => null,
    evaluate: async (fn, arg) =>
      typeof evaluateAnswer === 'function' ? evaluateAnswer(fn, arg) : evaluateAnswer,
    childFrames: () => children,
  };
}

// Stand-in page: frames() answers the top frame; $$('iframe') answers one handle per iframe frame.
function stubPage(topFrame, iframeFrames) {
  return {
    frames: () => [topFrame],
    $$: async (selector) =>
      selector === 'iframe' ? iframeFrames.map((frame) => ({ contentFrame: async () => frame })) : [],
  };
}

test('framesOf of a page with a top frame, one iframe frame and its child frame answers the three in that order, as frameUrls lists them', async () => {
  const wizard = await import('./wizard-reads.mjs');
  const child = stubFrame('child', false);
  const iframe = stubFrame('iframe', false, [child]);
  const top = stubFrame('top', false);
  const page = stubPage(top, [iframe]);
  const frames = await wizard.framesOf(page);
  assert.deepEqual(frames.map((f) => f.url()), ['top', 'iframe', 'child']);
  assert.deepEqual(await wizard.frameUrls(page), ['top', 'iframe', 'child']);
});

test('frameWithButton answers the child frame of an iframe when only that frame evaluate answers true', async () => {
  const { frameWithButton } = await import('./comments-reads.mjs');
  const child = stubFrame('child', true);
  const iframe = stubFrame('iframe', false, [child]);
  const top = stubFrame('top', false);
  const found = await frameWithButton(stubPage(top, [iframe]), 'Comments');
  assert.equal(found, child);
});

test('frameWithButton skips a frame whose evaluate throws and answers the next frame that answers true', async () => {
  const { frameWithButton } = await import('./comments-reads.mjs');
  const top = stubFrame('top', () => {
    throw new Error('detached');
  });
  const iframe = stubFrame('iframe', true, []);
  const found = await frameWithButton(stubPage(top, [iframe]), 'Comments');
  assert.equal(found, iframe);
});

test('frameWithButton answers null when no frame evaluate answers true', async () => {
  const { frameWithButton } = await import('./comments-reads.mjs');
  const iframe = stubFrame('iframe', false, [stubFrame('child', false)]);
  const top = stubFrame('top', false);
  assert.equal(await frameWithButton(stubPage(top, [iframe]), 'Comments'), null);
});

test('frameWithButton passes the given text as the argument of evaluate', async () => {
  const { frameWithButton } = await import('./comments-reads.mjs');
  const seen = [];
  const top = stubFrame('top', (fn, arg) => {
    seen.push(arg);
    return false;
  });
  await frameWithButton(stubPage(top, []), 'Comments');
  assert.ok(seen.includes('Comments'));
});

test('comments-check.mjs no longer holds findFrame, holds frameWithButton( and frameHolding(, and names framesLine( before the could-not-reach line', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.equal(text.includes('findFrame'), false);
  assert.ok(text.includes('frameWithButton('));
  assert.ok(text.includes('frameHolding('));
  const at = text.indexOf('framesLine(');
  assert.ok(at >= 0, 'framesLine( is absent');
  assert.ok(at < text.indexOf('could not reach the Comments screen'), 'framesLine( comes after the could-not-reach line');
});

test('pageLine of a frame answers the url, the text with each line break as one space, and the labels', async () => {
  const { pageLine } = await import('./comments-reads.mjs');
  const frame = stubFrame('u1', { text: 'a\nb c', labels: ['X', 'Y'] });
  assert.equal(await pageLine(frame), 'PAGE: u1 | a b c | X, Y');
  const crlf = stubFrame('u1', { text: 'a\r\nb\rc', labels: ['X', 'Y'] });
  assert.equal(await pageLine(crlf), 'PAGE: u1 | a b c | X, Y');
});

test('pageLine cuts the text part to its first 120 characters', async () => {
  const { pageLine } = await import('./comments-reads.mjs');
  const frame = stubFrame('u1', { text: 'a'.repeat(200), labels: ['X'] });
  const parts = (await pageLine(frame)).split(' | ');
  assert.equal(parts[1].length, 120);
});

test('pageLine lists at most the first 8 labels', async () => {
  const { pageLine } = await import('./comments-reads.mjs');
  const labels = Array.from({ length: 10 }, (_, i) => `L${i + 1}`);
  const parts = (await pageLine(stubFrame('u1', { text: 'x', labels }))).split(' | ');
  assert.equal(parts[2], 'L1, L2, L3, L4, L5, L6, L7, L8');
});

test('pageLine of a frame whose evaluate throws answers unreadable with no labels, and an empty label list answers (none)', async () => {
  const { pageLine } = await import('./comments-reads.mjs');
  const broken = stubFrame('u2', () => {
    throw new Error('detached');
  });
  assert.equal(await pageLine(broken), 'PAGE: u2 | <unreadable> | (none)');
  assert.equal(await pageLine(stubFrame('u3', { text: 'x', labels: [] })), 'PAGE: u3 | x | (none)');
});

test('pageLines of a page with a top frame, one iframe and its child answers three lines in walk order, each starting with its url', async () => {
  const { pageLines } = await import('./comments-reads.mjs');
  const answer = { text: '', labels: [] };
  const child = stubFrame('child', answer);
  const iframe = stubFrame('iframe', answer, [child]);
  const top = stubFrame('top', answer);
  const lines = await pageLines(stubPage(top, [iframe]));
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('PAGE: top |'));
  assert.ok(lines[1].startsWith('PAGE: iframe |'));
  assert.ok(lines[2].startsWith('PAGE: child |'));
});

test('failureScreenshotPath answers the comments-fail screenshot in the window home', async () => {
  const { failureScreenshotPath } = await import('./comments-reads.mjs');
  assert.equal(failureScreenshotPath(), '/tmp/28l-ide-window-home/comments-fail.png');
});

test('screensViewAction answers click for a folded view, none for an unfolded one and absent when there is no view', async () => {
  const { screensViewAction } = await import('./comments-reads.mjs');
  assert.equal(screensViewAction({ found: true, collapsed: true }), 'click');
  assert.equal(screensViewAction({ found: true, collapsed: false }), 'none');
  assert.equal(screensViewAction({ found: false, collapsed: false }), 'absent');
});

test('unfoldScreensView clicks a folded view with two evaluate calls and answers none or absent with one call', async () => {
  const { unfoldScreensView } = await import('./comments-reads.mjs');
  const pageWith = (answers) => {
    const page = {
      calls: 0,
      evaluate: async () => {
        page.calls += 1;
        return answers[page.calls - 1];
      },
    };
    return page;
  };
  const folded = pageWith([{ found: true, collapsed: true }, undefined]);
  assert.equal(await unfoldScreensView(folded), 'click');
  assert.equal(folded.calls, 2);
  const open = pageWith([{ found: true, collapsed: false }]);
  assert.equal(await unfoldScreensView(open), 'none');
  assert.equal(open.calls, 1);
  const absent = pageWith([{ found: false, collapsed: false }]);
  assert.equal(await unfoldScreensView(absent), 'absent');
  assert.equal(absent.calls, 1);
});

test('comments-check.mjs calls unfoldScreensView, pageLines and failureScreenshotPath, and unfoldScreensView( comes before the tab wait', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('unfoldScreensView('));
  assert.ok(text.includes('pageLines('));
  assert.ok(text.includes('failureScreenshotPath('));
  const at = text.indexOf('unfoldScreensView(');
  assert.ok(at < text.indexOf('frameWithButton(page, TEXT.tab)'), 'unfoldScreensView( comes after the tab wait');
});

test('unfoldScreensView finds the screens part by its id in both calls, clicks the header in the second, and never uses the title text', async () => {
  const { unfoldScreensView } = await import('./comments-reads.mjs');
  const { partSelector } = await import('./wizard-reads.mjs');
  const calls = [];
  const answers = [{ found: true, collapsed: true }, undefined];
  const page = {
    evaluate: async (...args) => {
      calls.push(args);
      return answers[calls.length - 1];
    },
  };
  await unfoldScreensView(page);
  assert.equal(calls.length, 2);
  const screens = partSelector('jawataChat.screens');
  assert.ok(calls[0].includes(screens), 'the first call lacks the screens part selector');
  assert.ok(calls[1].includes(screens), 'the second call lacks the screens part selector');
  assert.ok(calls[1].includes('.theia-view-container-part-header'), 'the second call lacks the header selector');
  assert.equal(calls.flat().includes('.theia-view-container-part-title'), false);
});

test("leftBarAction answers click for a collapsed left bar, none for an open one and absent when there is none", async () => {
  const { leftBarAction } = await import('./comments-reads.mjs');
  assert.equal(leftBarAction({ found: true, collapsed: true }), 'click');
  assert.equal(leftBarAction({ found: true, collapsed: false }), 'none');
  assert.equal(leftBarAction({ found: false, collapsed: false }), 'absent');
});

test('expandLeftBar answers click with two evaluate calls for a collapsed left bar, none with one for an open one, absent with one for none', async () => {
  const { expandLeftBar } = await import('./comments-reads.mjs');
  const pageWith = (answers) => {
    const calls = [];
    return {
      calls,
      evaluate: async (...args) => {
        calls.push(args);
        return answers[calls.length - 1];
      },
    };
  };
  const collapsed = pageWith([{ found: true, collapsed: true }, undefined]);
  assert.equal(await expandLeftBar(collapsed), 'click');
  assert.equal(collapsed.calls.length, 2);
  assert.ok(collapsed.calls[0].includes('#theia-left-content-panel'), 'the first call lacks the left panel selector');
  assert.ok(collapsed.calls[1].includes('#shell-tab-explorer-view-container'), 'the second call lacks the explorer tab selector');
  const open = pageWith([{ found: true, collapsed: false }]);
  assert.equal(await expandLeftBar(open), 'none');
  assert.equal(open.calls.length, 1);
  const absent = pageWith([{ found: false, collapsed: false }]);
  assert.equal(await expandLeftBar(absent), 'absent');
  assert.equal(absent.calls.length, 1);
});

test('comments-check.mjs runs openExplorer, unfoldScreensView, the screens height, then the tab wait, with no expandLeftBar, and prints its step lines', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  const open = text.indexOf('openExplorer(');
  const unfold = text.indexOf('unfoldScreensView(');
  const height = text.indexOf("heightVerdict('screens'");
  const tab = text.indexOf('frameWithButton(page, TEXT.tab)');
  assert.ok(open >= 0 && open < unfold, 'openExplorer( does not come before unfoldScreensView(');
  assert.ok(unfold < height, "heightVerdict('screens' does not come after unfoldScreensView(");
  assert.ok(height < tab, 'the screens height is not read before the tab wait');
  assert.equal(text.includes('expandLeftBar('), false, 'expandLeftBar( is still called');
  assert.equal(text.split('READ comments: FAIL').length - 1, 2, 'READ comments: FAIL is not literal exactly twice');
  assert.ok(text.split('commentsStepLine(').length - 1 >= 7, 'commentsStepLine( occurs fewer than 7 times');
  assert.ok(text.split('reportFailure(page, folderMode)').length - 1 >= 8, 'reportFailure(page, folderMode) occurs fewer than 8 times');
});

test('explorerAction of a hidden Explorer icon answers click, of an active one none, and of no icon absent', async () => {
  const { explorerAction } = await import('./comments-reads.mjs');
  assert.equal(explorerAction({ found: true, current: false }), 'click');
  assert.equal(explorerAction({ found: true, current: true }), 'none');
  assert.equal(explorerAction({ found: false, current: false }), 'absent');
});

test('openExplorer clicks the explorer tab once with a real click when it is hidden, and never clicks when it is active or absent', async () => {
  const { openExplorer } = await import('./comments-reads.mjs');
  const fake = (state) => {
    const page = {
      evaluateCalls: 0,
      clicks: [],
      evaluate: async () => {
        page.evaluateCalls += 1;
        return state;
      },
      click: async (selector) => {
        page.clicks.push(selector);
      },
    };
    return page;
  };
  const hidden = fake({ found: true, current: false });
  assert.equal(await openExplorer(hidden), 'click');
  assert.equal(hidden.evaluateCalls, 1);
  assert.deepEqual(hidden.clicks, ['#shell-tab-explorer-view-container']);
  const active = fake({ found: true, current: true });
  assert.equal(await openExplorer(active), 'none');
  assert.deepEqual(active.clicks, []);
  const absent = fake({ found: false, current: false });
  assert.equal(await openExplorer(absent), 'absent');
  assert.deepEqual(absent.clicks, []);
});

test('commentsStepName answers the eight step names for steps 1 to 8 and throws a RangeError naming the value for 0 and 9', async () => {
  const { commentsStepName } = await import('./comments-reads.mjs');
  const names = [1, 2, 3, 4, 5, 6, 7, 8].map((step) => commentsStepName(step));
  assert.deepEqual(names, ['app shell', 'Explorer icon', 'Screens view', 'screens height', 'Comments tab', 'Open button', 'document read', 'finish the reading']);
  for (const bad of [0, 9]) {
    assert.throws(() => commentsStepName(bad), (err) => err instanceof RangeError && err.message.includes(String(bad)));
  }
});

test('commentsStepLine of step 4 with empty detail is the FAIL line naming screens height, and of step 5 with a detail adds it after a colon', async () => {
  const { commentsStepLine } = await import('./comments-reads.mjs');
  assert.equal(commentsStepLine(4, ''), 'READ comments: FAIL step 4 screens height');
  assert.equal(
    commentsStepLine(5, 'could not reach the Comments screen'),
    'READ comments: FAIL step 5 Comments tab: could not reach the Comments screen',
  );
});

test('pathFieldIn answers the location text input when a modal has one, the file name field when only that, and null for none', async () => {
  const { pathFieldIn } = await import('./comments-reads.mjs');
  const modal = (inputs) => ({ classes: 'dialogOverlay', text: '', inputs, toggleId: null });
  assert.equal(pathFieldIn([modal([{ classes: 'theia-select theia-LocationTextInput', placeholder: '', id: '' }])]), 'input.theia-LocationTextInput');
  assert.equal(pathFieldIn([modal([{ classes: 'theia-input theia-FileNameTextField', placeholder: '', id: '' }])]), 'input.theia-FileNameTextField');
  assert.equal(pathFieldIn([modal([{ classes: 'theia-input', placeholder: '', id: '' }])]), null);
  assert.equal(pathFieldIn([]), null);
});

test('dialogAction answers type for a modal with the location text input, toggle for a modal with no field and toggleId select-input, none otherwise', async () => {
  const { dialogAction } = await import('./comments-reads.mjs');
  const modal = (inputs, toggleId) => ({ classes: 'dialogOverlay', text: '', inputs, toggleId });
  assert.equal(dialogAction([modal([{ classes: 'theia-LocationTextInput', placeholder: '', id: '' }], null)]), 'type');
  assert.equal(dialogAction([modal([], 'select-input')]), 'toggle');
  assert.equal(dialogAction([modal([], null)]), 'none');
  assert.equal(dialogAction([]), 'none');
});

test('dialogLine of one modal names found, its classes and text with line breaks as spaces, and its location field', async () => {
  const { dialogLine } = await import('./comments-reads.mjs');
  const modal = {
    classes: 'dialogOverlay',
    text: 'Open a Markdown file\nCancel',
    inputs: [{ classes: 'theia-LocationTextInput', placeholder: '', id: '' }],
    toggleId: null,
  };
  assert.equal(dialogLine([modal]), 'DIALOG: found | dialogOverlay Open a Markdown file Cancel | theia-LocationTextInput');
});

test('dialogLine cuts a modal text to its first 120 characters, and names an input by its placeholder, else by its id', async () => {
  const { dialogLine } = await import('./comments-reads.mjs');
  const modal = {
    classes: 'c',
    text: 'x'.repeat(200),
    inputs: [
      { classes: 'k', placeholder: 'Type a path', id: 'p' },
      { classes: 'k2', placeholder: '', id: 'by-id' },
    ],
    toggleId: null,
  };
  assert.equal(dialogLine([modal]), `DIALOG: found | c ${'x'.repeat(120)} | Type a path, by-id`);
});

test('dialogLine of no modal is DIALOG: none with two spaces and a trailing space, and noDialogLine is the step 7a FAIL line', async () => {
  const { dialogLine, noDialogLine } = await import('./comments-reads.mjs');
  assert.equal(dialogLine([]), 'DIALOG: none |  | ');
  assert.equal(noDialogLine(), 'READ comments: FAIL step 7a no dialog after Open');
});

test('readDialogs answers the canned modals of one evaluate call', async () => {
  const { readDialogs } = await import('./comments-reads.mjs');
  const canned = [{ classes: 'dialogOverlay', text: 'x', inputs: [], toggleId: null }];
  let calls = 0;
  const page = {
    evaluate: async () => {
      calls += 1;
      return canned;
    },
  };
  assert.deepEqual(await readDialogs(page), canned);
  assert.equal(calls, 1);
});

test('comments-check.mjs reads the dialog and writes the give-up line before the first page.keyboard.type(, and its screenshot comes before the typing', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('dialogLine('));
  assert.ok(text.includes('dialogAction('));
  assert.ok(text.includes('noDialogLine('));
  const type = text.indexOf('page.keyboard.type(');
  assert.ok(type >= 0, 'page.keyboard.type( is absent');
  assert.ok(text.indexOf('dialogLine(') < type, 'dialogLine( does not come before the typing');
  assert.ok(text.indexOf('dialogAction(') < type, 'dialogAction( does not come before the typing');
  assert.ok(text.indexOf('comments-open.png') < type, 'the open-dialog screenshot does not come before the typing');
  assert.ok(text.indexOf('noDialogLine(') < type, 'noDialogLine( is not written before the typing');
});

test('isTraceText returns true for a text that starts with DIALOGTRACE and a space', () => {
  assert.equal(isTraceText('DIALOGTRACE page-call openDialog'), true);
});

test('isTraceText returns false for a text that does not start with DIALOGTRACE and a space', () => {
  for (const text of [' DIALOGTRACE x', 'dialogtrace x', 'xDIALOGTRACE x', 'DIALOGTRACE', '']) {
    assert.equal(isTraceText(text), false, JSON.stringify(text));
  }
});

test('isTraceText returns false for a non-string', () => {
  for (const value of [undefined, null, 42, { text: 'DIALOGTRACE x' }]) {
    assert.equal(isTraceText(value), false);
  }
});

test('traceReport with two page texts and a two-line host text returns the page lines then the host lines in order', () => {
  assert.deepEqual(
    traceReport(['DIALOGTRACE p1', 'DIALOGTRACE p2'], 'DIALOGTRACE h1\nDIALOGTRACE h2'),
    ['TRACE page: DIALOGTRACE p1', 'TRACE page: DIALOGTRACE p2', 'TRACE host: DIALOGTRACE h1', 'TRACE host: DIALOGTRACE h2'],
  );
});

test('traceReport with an empty pageTexts array returns TRACE page: none followed by the host lines', () => {
  assert.deepEqual(traceReport([], 'DIALOGTRACE h1'), ['TRACE page: none', 'TRACE host: DIALOGTRACE h1']);
});

test('traceReport keeps host lines in file order and skips each empty line', () => {
  assert.deepEqual(
    traceReport([], 'DIALOGTRACE a\n\nDIALOGTRACE b\n'),
    ['TRACE page: none', 'TRACE host: DIALOGTRACE a', 'TRACE host: DIALOGTRACE b'],
  );
});

test('traceReport with an empty, null or undefined host text returns TRACE host: none after the page lines', () => {
  for (const host of ['', null, undefined]) {
    assert.deepEqual(traceReport(['DIALOGTRACE p1'], host), ['TRACE page: DIALOGTRACE p1', 'TRACE host: none']);
  }
});

test('traceReport with both empty returns TRACE page: none then TRACE host: none', () => {
  assert.deepEqual(traceReport([], ''), ['TRACE page: none', 'TRACE host: none']);
});

test('commentsFolderFromEnv answers null for an env with no folder or an empty one', async () => {
  const { commentsFolderFromEnv } = await import('./comments-reads.mjs');
  assert.equal(commentsFolderFromEnv({}), null);
  assert.equal(commentsFolderFromEnv({ JAWATA_COMMENTS_FOLDER: '' }), null);
});

test('commentsFolderFromEnv answers the folder when it is an absolute path', async () => {
  const { commentsFolderFromEnv } = await import('./comments-reads.mjs');
  assert.equal(commentsFolderFromEnv({ JAWATA_COMMENTS_FOLDER: '/tmp/x' }), '/tmp/x');
});

test('commentsFolderFromEnv throws naming JAWATA_COMMENTS_FOLDER for a relative path', async () => {
  const { commentsFolderFromEnv } = await import('./comments-reads.mjs');
  assert.throws(
    () => commentsFolderFromEnv({ JAWATA_COMMENTS_FOLDER: 'relative/dir' }),
    (e) => e.message.includes('JAWATA_COMMENTS_FOLDER') && e.message.includes('must be an absolute folder path'),
  );
});

test('commentsLaunchArguments adds the folder as the last element after the window arguments', async () => {
  const { commentsLaunchArguments } = await import('./comments-reads.mjs');
  const { electronLaunchArguments } = await import('./window-reads.mjs');
  const args = commentsLaunchArguments('/r', 9345, '/p', '/tmp/f');
  assert.deepEqual(args, [...electronLaunchArguments('/r', 9345, '/p'), '/tmp/f']);
  assert.equal(args[args.length - 1], '/tmp/f');
});

test('commentsLaunchArguments with a null folder answers the window arguments unchanged', async () => {
  const { commentsLaunchArguments } = await import('./comments-reads.mjs');
  const { electronLaunchArguments } = await import('./window-reads.mjs');
  assert.deepEqual(commentsLaunchArguments('/r', 9345, '/p', null), electronLaunchArguments('/r', 9345, '/p'));
});

test('commentsShotPath answers the named shot in the window home, with -folder added in folder mode', async () => {
  const { commentsShotPath } = await import('./comments-reads.mjs');
  assert.equal(commentsShotPath('comments-open', false), '/tmp/28l-ide-window-home/comments-open.png');
  assert.equal(commentsShotPath('comments-open-after', true), '/tmp/28l-ide-window-home/comments-open-after-folder.png');
});

test('the screenshot paths answer the -folder names in folder mode and the old names without an argument', async () => {
  const { commentsScreenshotPath, failureScreenshotPath } = await import('./comments-reads.mjs');
  assert.equal(commentsScreenshotPath(true), '/tmp/28l-ide-window-home/comments-folder.png');
  assert.equal(failureScreenshotPath(true), '/tmp/28l-ide-window-home/comments-fail-folder.png');
  assert.equal(commentsScreenshotPath(), '/tmp/28l-ide-window-home/comments.png');
  assert.equal(failureScreenshotPath(), '/tmp/28l-ide-window-home/comments-fail.png');
});

test('FOLDER_README_NAME is readme.txt and FOLDER_README_TEXT is the check folder sentence', async () => {
  const { FOLDER_README_NAME, FOLDER_README_TEXT } = await import('./comments-reads.mjs');
  assert.equal(FOLDER_README_NAME, 'readme.txt');
  assert.equal(FOLDER_README_TEXT, 'jawata comments check folder');
});

test('comments-check.mjs calls commentsFolderFromEnv, commentsLaunchArguments and commentsShotPath', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('commentsFolderFromEnv('));
  assert.ok(text.includes('commentsLaunchArguments('));
  assert.ok(text.includes('commentsShotPath('));
});

test('comments-check.mjs holds no literal comments-open.png and no literal comments-open-after.png', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.equal(text.includes('comments-open.png'), false);
  assert.equal(text.includes('comments-open-after.png'), false);
});

test('comments-check.mjs waits 15 s for the native dialog (nativeMs: 15000) and no longer 3 s (nativeMs: 3000)', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('nativeMs: 15000'));
  assert.equal(text.includes('nativeMs: 3000'), false);
});

test('comments-check.mjs creates the folder recursively and names the README file from FOLDER_README_NAME', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('mkdirSync(folder, { recursive: true })'));
  assert.ok(text.includes('FOLDER_README_NAME'));
});

test('every reportFailure call in comments-check.mjs passes folderMode as its second argument', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  const all = text.match(/reportFailure\(/g) ?? [];
  const withFolderMode = text.match(/reportFailure\(page, folderMode\)/g) ?? [];
  // one of each is the declaration `async function reportFailure(page, folderMode)`, which is not a call
  assert.ok(all.length - 1 > 0);
  assert.equal(withFolderMode.length - 1, all.length - 1);
});

test('screenPictureArguments answers import with the root window, scrot with the path, and throws naming any other tool', async () => {
  const { screenPictureArguments } = await import('./comments-reads.mjs');
  assert.deepEqual(screenPictureArguments('import', '/tmp/x.png'), { command: 'import', args: ['-window', 'root', '/tmp/x.png'] });
  assert.deepEqual(screenPictureArguments('scrot', '/tmp/x.png'), { command: 'scrot', args: ['/tmp/x.png'] });
  assert.throws(() => screenPictureArguments('maim', '/tmp/x.png'), (e) => e.message.includes('maim'));
});

test('nativeDialogKeystrokes answers the ctrl+l, type and Return lists of the path in that order, and throws for a relative path', async () => {
  const { nativeDialogKeystrokes } = await import('./comments-reads.mjs');
  assert.deepEqual(nativeDialogKeystrokes('/tmp/28l-ide-window-home/docs/callouts.md'), [
    ['key', 'ctrl+l'],
    ['type', '/tmp/28l-ide-window-home/docs/callouts.md'],
    ['key', 'Return'],
  ]);
  assert.throws(() => nativeDialogKeystrokes('relative.md'), (e) => e.message.includes('relative.md'));
});

test('holdsNativeDialog answers true for a name with Open, Select or Choose in any case, false for other names and for an empty list', async () => {
  const { holdsNativeDialog } = await import('./comments-reads.mjs');
  assert.equal(holdsNativeDialog(['jawata-ide', 'Open File']), true);
  assert.equal(holdsNativeDialog(['jawata-ide', 'Select Folder']), true);
  assert.equal(holdsNativeDialog(['jawata-ide', 'choose a file']), true);
  assert.equal(holdsNativeDialog(['jawata-ide', 'readme.txt - jawata-ide']), false);
  assert.equal(holdsNativeDialog([]), false);
});

test('the native line builders answer the exact texts: screen picture, window, dialog present or absent, and the step 7b FAIL line', async () => {
  const lines = await import('./comments-reads.mjs');
  assert.equal(lines.nativePictureLine('/tmp/x.png'), 'NATIVE: screen picture /tmp/x.png');
  assert.equal(lines.nativeWindowLine('jawata-ide'), 'NATIVE: window jawata-ide');
  assert.equal(lines.nativeDialogLine(true), 'NATIVE: dialog present');
  assert.equal(lines.nativeDialogLine(false), 'NATIVE: dialog absent');
  assert.equal(lines.noNativeDialogLine(), 'READ comments: FAIL step 7b native dialog absent');
});

test('comments-check.mjs uses the native picture, keystroke, window-name and dialog functions and the comments-native-absent picture', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.ok(text.includes('screenPictureArguments('));
  assert.ok(text.includes('nativeDialogKeystrokes('));
  assert.ok(text.includes('holdsNativeDialog('));
  assert.ok(text.includes('nativeDialogLine('));
  assert.ok(text.includes('noNativeDialogLine('));
  assert.ok(text.includes('comments-native-absent'));
});

test('comments-check.mjs reads the native dialog after the Open click and before the first page.keyboard.type(', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  const click = text.indexOf('clickButton(screenFrame, TEXT.openButton)');
  const native = text.indexOf('holdsNativeDialog(');
  const typing = text.indexOf('page.keyboard.type(');
  assert.ok(click >= 0, 'the Open click is not in the check');
  assert.ok(native > click, 'holdsNativeDialog( does not come after the Open click');
  assert.ok(native < typing, 'holdsNativeDialog( does not come before the first page.keyboard.type(');
});

test('comments-check.mjs runs the page-level dialog branch only under if (!nativeDriven), before the first page.keyboard.type(', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  const guard = text.indexOf('if (!nativeDriven)');
  assert.ok(guard >= 0, 'if (!nativeDriven) is not in the check');
  assert.ok(guard < text.indexOf('page.keyboard.type('), 'if (!nativeDriven) does not come before the first page.keyboard.type(');
});

test('comments-check.mjs holds no THEIA_ELECTRON_DISABLE_NATIVE_ELEMENTS', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('./comments-check.mjs', import.meta.url), 'utf8');
  assert.equal(text.includes('THEIA_ELECTRON_DISABLE_NATIVE_ELEMENTS'), false);
});
