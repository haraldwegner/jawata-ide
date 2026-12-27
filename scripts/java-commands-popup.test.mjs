// Pins the folder pop-up's accept label and its Escape close, and the wiring of both into the Java window check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POPUP_ACCEPT_LABEL, closePopUp } from './java-commands-popup.mjs';

const CHECK_SOURCE = readFileSync(new URL('./java-commands-check.mjs', import.meta.url), 'utf8');

// A stand-in page that records each key it is given.
function recordingPage() {
  const pressed = [];
  return { pressed, keyboard: { press: async (key) => { pressed.push(key); } } };
}

// Stand-ins for the dialogs: readDialogs answers the current dialog list; a dialog closes after `closeAfter` Escapes.
function dialogsClosingAfter(page, closeAfter) {
  return {
    readDialogs: async () => (page.pressed.length >= closeAfter ? [] : ['folder']),
    dialogClosed: (dialogs) => dialogs.length === 0,
  };
}

test('POPUP_ACCEPT_LABEL is Theia\'s own Open', () => {
  assert.equal(POPUP_ACCEPT_LABEL, 'Open');
});

test('closePopUp presses no key when the pop-up is already closed and answers true', async () => {
  const page = recordingPage();
  const sleeps = [];
  const answer = await closePopUp({
    page,
    readDialogs: async () => [],
    dialogClosed: (dialogs) => dialogs.length === 0,
    sleep: async (ms) => { sleeps.push(ms); },
    settleMs: 10,
    attempts: 5,
  });
  assert.equal(answer, true);
  assert.deepEqual(page.pressed, []);
});

test('closePopUp presses Escape twice and answers true when the dialog is gone after the second', async () => {
  const page = recordingPage();
  const stand = dialogsClosingAfter(page, 2);
  const answer = await closePopUp({
    page,
    readDialogs: stand.readDialogs,
    dialogClosed: stand.dialogClosed,
    sleep: async () => {},
    settleMs: 10,
    attempts: 5,
  });
  assert.equal(answer, true);
  assert.deepEqual(page.pressed, ['Escape', 'Escape']);
});

test('closePopUp presses Escape exactly attempts times and answers false when the dialog never closes', async () => {
  const page = recordingPage();
  const stand = dialogsClosingAfter(page, Infinity);
  const answer = await closePopUp({
    page,
    readDialogs: stand.readDialogs,
    dialogClosed: stand.dialogClosed,
    sleep: async () => {},
    settleMs: 10,
    attempts: 3,
  });
  assert.equal(answer, false);
  assert.deepEqual(page.pressed, ['Escape', 'Escape', 'Escape']);
});

test('closePopUp waits settleMs once after each Escape', async () => {
  const page = recordingPage();
  const sleeps = [];
  const stand = dialogsClosingAfter(page, 2);
  await closePopUp({
    page,
    readDialogs: stand.readDialogs,
    dialogClosed: stand.dialogClosed,
    sleep: async (ms) => { sleeps.push(ms); },
    settleMs: 25,
    attempts: 5,
  });
  assert.deepEqual(sleeps, [25, 25]);
});

test('java-commands-check imports the accept label and the close from the popup module', () => {
  assert.match(CHECK_SOURCE, /import \{[^}]*POPUP_ACCEPT_LABEL[^}]*\} from '\.\/java-commands-popup\.mjs';/);
  assert.match(CHECK_SOURCE, /import \{[^}]*closePopUp[^}]*\} from '\.\/java-commands-popup\.mjs';/);
});

test('java-commands-check holds no openLabelOf and no BUILT_EXTENSION', () => {
  assert.equal(CHECK_SOURCE.includes('openLabelOf'), false);
  assert.equal(CHECK_SOURCE.includes('BUILT_EXTENSION'), false);
});

test('openFolderInPopUp takes the label with POPUP_ACCEPT_LABEL as its default', () => {
  assert.match(CHECK_SOURCE, /async function openFolderInPopUp\(page, parent, label = POPUP_ACCEPT_LABEL\)/);
});

test('openFolderInPopUp closes the pop-up with closePopUp in a catch before it rethrows', () => {
  const start = CHECK_SOURCE.indexOf('async function openFolderInPopUp(');
  assert.ok(start >= 0, 'openFolderInPopUp is defined');
  const body = CHECK_SOURCE.slice(start, CHECK_SOURCE.indexOf('\n}\n', start));
  assert.match(body, /catch \(error\)/);
  assert.ok(body.indexOf('closePopUp(') > body.indexOf('catch (error)'), 'closePopUp is called inside the catch');
  assert.ok(body.indexOf('closePopUp(') < body.indexOf('throw error'), 'closePopUp is called before throw error');
});

test('java-commands-check imports fixturePom and builds both fixture poms with it', () => {
  assert.match(CHECK_SOURCE, /import \{[^}]*fixturePom[^}]*\} from '\.\/java-commands-fixture\.mjs';/);
  assert.ok(CHECK_SOURCE.includes("fixturePom('demo')"));
  assert.ok(CHECK_SOURCE.includes("fixturePom('demo2')"));
});

test('java-commands-check holds no hand-written project pom', () => {
  assert.equal(CHECK_SOURCE.includes('<project><modelVersion>'), false);
});
