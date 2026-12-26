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

test('commentsLaunchEnvironment with the folder of makeStandInPath answers PATH equal to that folder then the given system folder and HOME equal to folders.home', () => {
  const root = mkdtempSync('/tmp/comments-ok-');
  try {
    const home = join(root, 'home');
    mkdirSync(home, { recursive: true });
    const standIn = makeStandInPath(root);
    const system = mkdtempSync(join(root, 'system-'));
    const env = commentsLaunchEnvironment({ PATH: '/usr/bin' }, { home, standIn, systemDirs: [system] });
    assert.equal(env.PATH, `${standIn}:${system}`);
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
