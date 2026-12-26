// Tests of the frame walk that finds the wizard view: frameHolding, wizardFrame, frameUrls and framesLine of wizard-reads.mjs.
// Stand-in pages, frames and iframe handles are plain objects; nothing real is started.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameHolding, wizardFrame, frameUrls, framesLine, WIZARD_SECTION } from './wizard-reads.mjs';

// A stand-in frame: url, a $ that answers an element or null (or throws when told to), and childFrames.
function frame(url, { holds = false, throws = false, children = [], seen = [] } = {}) {
  return {
    url: () => url,
    $: async (selector) => {
      seen.push(selector);
      if (throws) throw new Error('detached frame');
      return holds ? { selector } : null;
    },
    childFrames: () => children,
  };
}

// A stand-in iframe handle: contentFrame answers the given frame (or null).
function handle(contentFrame) {
  return { contentFrame: async () => contentFrame };
}

// A stand-in page: frames() answers the given frames; $$('iframe') answers the given handles.
function page(frames, handles = []) {
  return {
    frames: () => frames,
    $$: async (selector) => (selector === 'iframe' ? handles : []),
  };
}

test('wizardFrame answers the child frame of an iframe frame when the top frame does not hold the element', async () => {
  const child = frame('child-url', { holds: true });
  const iframeFrame = frame('iframe-url', { children: [child] });
  const top = frame('top-url');
  const p = page([top], [handle(iframeFrame)]);
  assert.equal(await wizardFrame(p), child);
});

test('a frame whose $ throws is skipped and the next frame holding the element is still answered', async () => {
  const bad = frame('bad-url', { throws: true });
  const good = frame('good-url', { holds: true });
  const p = page([bad, good]);
  assert.equal(await wizardFrame(p), good);
});

test('a handle whose contentFrame answers null is skipped and does not stop the search', async () => {
  const holding = frame('holding-url', { holds: true });
  const p = page([], [handle(null), handle(holding)]);
  assert.equal(await wizardFrame(p), holding);
});

test('wizardFrame answers null when no frame holds the element', async () => {
  const top = frame('top-url');
  const iframeFrame = frame('iframe-url');
  const p = page([top], [handle(iframeFrame)]);
  assert.equal(await wizardFrame(p), null);
});

test('frameUrls of the iframe page lists the top, iframe and child urls, each once', async () => {
  const child = frame('child-url', { holds: true });
  const iframeFrame = frame('iframe-url', { children: [child] });
  const top = frame('top-url');
  // the iframe frame is in frames() as well as behind its handle: it must be listed once
  const p = page([top, iframeFrame], [handle(iframeFrame)]);
  assert.deepEqual(await frameUrls(p), ['top-url', 'iframe-url', 'child-url']);
});

test('framesLine of two urls is FRAMES with both urls, and of an empty list is FRAMES (none)', () => {
  assert.equal(framesLine(['a-url', 'b-url']), 'FRAMES: a-url b-url');
  assert.equal(framesLine([]), 'FRAMES: (none)');
});

test('frameHolding passes its selector argument to the $ of each frame it looks at', async () => {
  const seen = [];
  const top = frame('top-url', { seen });
  const p = page([top]);
  await frameHolding(p, 'x.probe-selector');
  assert.ok(seen.includes('x.probe-selector'), `seen: ${seen.join(',')}`);
  assert.equal(WIZARD_SECTION, 'section.screen-fold');
});
