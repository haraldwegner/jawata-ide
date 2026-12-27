// Runs the real clickRevealedNode of java-commands-window.mjs against a stand-in page whose document answers the Theia tree's
// row and toggle selectors. A collapsed toggle opens the rows it hides when it is clicked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clickRevealedNode } from './java-commands-window.mjs';

const WINDOW_SOURCE = readFileSync(new URL('./java-commands-window.mjs', import.meta.url), 'utf8');

// A toggle element: its box and its class names; its selector is the one a row answers it for.
function toggleOf(selector, box, classes) {
  const element = {
    box,
    classNames: new Set(classes),
    getBoundingClientRect: () => element.box,
    classList: { contains: (name) => element.classNames.has(name) },
  };
  return { selector, element };
}

// A tree row: its text, its box, its toggle (or null) and the rows a click on a collapsed toggle reveals.
function node(text, box, toggle = null, opens = []) {
  return { text, box, toggle, opens };
}

// The row element the stand-in document answers: innerText, its box, and querySelector for its toggle's selector only.
function rowElement(row) {
  return {
    innerText: row.text,
    getBoundingClientRect: () => row.box,
    querySelector: (selector) => (row.toggle && row.toggle.selector === selector ? row.toggle.element : null),
  };
}

function inside(box, x, y) {
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}

// A page whose document is installed for each evaluate and restored after it; a click on a collapsed toggle reveals its rows.
function standIn(rows) {
  const state = { visible: [...rows], clicks: [] };
  return {
    clicks: state.clicks,
    async evaluate(fn, ...args) {
      const saved = globalThis.document;
      globalThis.document = {
        querySelectorAll: (selector) => (selector === '.theia-TreeNode' ? state.visible.map(rowElement) : []),
      };
      try {
        return fn(...args);
      } finally {
        if (saved === undefined) delete globalThis.document;
        else globalThis.document = saved;
      }
    },
    mouse: {
      async click(x, y) {
        state.clicks.push({ x, y });
        for (const row of state.visible) {
          if (!row.toggle) continue;
          const { element } = row.toggle;
          if (!element.classNames.has('theia-mod-collapsed') || !inside(element.box, x, y)) continue;
          element.classNames.delete('theia-mod-collapsed');
          for (const opened of row.opens) if (!state.visible.includes(opened)) state.visible.push(opened);
          return;
        }
      },
    },
  };
}

const noSleep = async () => {};

test('a collapsed folder is opened by a click on its toggle, then the named node is clicked', async () => {
  const pasted = node('Pasted.java', { x: 20, y: 40, width: 100, height: 20 });
  const folder = node('demo', { x: 0, y: 0, width: 100, height: 20 },
    toggleOf('.theia-ExpansionToggle', { x: 0, y: 0, width: 10, height: 10 }, ['theia-ExpansionToggle', 'theia-mod-collapsed']),
    [pasted]);
  const page = standIn([folder]);
  await clickRevealedNode({ page, name: 'Pasted.java', sleep: noSleep, settleMs: 0 });
  assert.deepEqual(page.clicks, [{ x: 5, y: 5 }, { x: 70, y: 50 }]);
});

test('an expanded folder is never clicked as a toggle: with the node shown, the only click is the node', async () => {
  const pasted = node('Pasted.java', { x: 20, y: 40, width: 100, height: 20 });
  const folder = node('demo', { x: 0, y: 0, width: 100, height: 20 },
    toggleOf('.theia-ExpansionToggle', { x: 0, y: 0, width: 10, height: 10 }, ['theia-ExpansionToggle']));
  const page = standIn([folder, pasted]);
  await clickRevealedNode({ page, name: 'Pasted.java', sleep: noSleep, settleMs: 0 });
  assert.deepEqual(page.clicks, [{ x: 70, y: 50 }]);
});

test('a toggle with only the old class name theia-TreeNodeToggle is not a toggle: the node absent throws with no click', async () => {
  const folder = node('demo', { x: 0, y: 0, width: 100, height: 20 },
    toggleOf('.theia-TreeNodeToggle', { x: 0, y: 0, width: 10, height: 10 }, ['theia-mod-collapsed']));
  const page = standIn([folder]);
  await assert.rejects(
    clickRevealedNode({ page, name: 'Pasted.java', sleep: noSleep, settleMs: 0 }),
    e => e instanceof Error && e.message.includes('no collapsed folder is left to open'),
  );
  assert.equal(page.clicks.length, 0);
});

test('the window module names the toggle theia-ExpansionToggle and not the old name, and holds no GUESS for the class', () => {
  assert.ok(WINDOW_SOURCE.includes('.theia-ExpansionToggle'));
  assert.equal(WINDOW_SOURCE.includes('.theia-TreeNodeToggle'), false);
  assert.equal(WINDOW_SOURCE.includes('GUESS: that class name'), false);
});
