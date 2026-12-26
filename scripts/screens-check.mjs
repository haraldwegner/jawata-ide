// The Screens window check (the window row `screens-check`): starts the built app, opens the Screens page, clicks each tab and
// feeds the tab labels, each tab's frame text, and each of the 16 studio screens' marker to the readers of screens-reads.mjs.
// Prints one READ line per point and exits 1 on any FAIL.
// Written and syntax-checked, NOT run: no window, no build. The test manager runs it under the window lock.
//
// GUESSES (inferred, to be confirmed on the first run):
//  - the Screens frame: the frame that holds `nav.nav-tabs` (frameHolding of wizard-reads.mjs); the page when no frame holds it.
//  - the tab selector: `button.tab` of the Screens page (App.svelte lines 427-486).
//  - the active tab: the button whose class list holds `active`.
//  - the frame text: the text of the Screens frame body after the tab is clicked, read through the debug port.
//  - the 16 markers: the `SCREENS` entries of scripts/screens-reads.mjs, each read from its screen's own markup (line beside each entry).
//  - the context menu: a right click on the first visible text field of the Dashboard tab, closed by Escape.
//  - the About dialog: opened from the Help tab's About button, closed by its `button[aria-label="Close modal"]`.
//  - the Delete all workspaces confirm dialog: opened only when its button is present and enabled, closed by Escape. The code never
//    clicks the dialog's OK button (`.btn-confirm`), never presses Enter in that dialog, and never clicks any control that deletes,
//    starts or stops anything.
//  - the debug port 9347 and the app launch by the built electron binary, as java-check.mjs does.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREENS, screenEmptyReading, screenErrorReading, screenReading, screenTabsReading } from './screens-reads.mjs';
import { frameHolding } from './wizard-reads.mjs';

const SHOTS = '/tmp/28l-screens-check';
const APP_LOG = join(SHOTS, 'screens-app.log');
const DEBUG_PORT = 9347;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, settleMs: 800 };
const TAB_SELECTOR = 'button.tab';
const ACTIVE_CLASS = 'active';
const TEXT_FIELD = 'input[type=text], input[type=search], input[type=url], input[type=email], input[type=number], input[type=password], input[type=tel], input:not([type]), textarea';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function importPuppeteer() {
  try {
    return await import('puppeteer-core');
  } catch {
    return null;
  }
}

async function debugPortAnswers() {
  try {
    return (await fetch(`${DEBUG_URL}/json/version`)).ok;
  } catch {
    return false;
  }
}

/** Runs one reading; a point that cannot be read is a FAIL line, not a stop, so the other points still print. */
async function point(results, name, reading) {
  try {
    results.push(await reading());
  } catch (error) {
    results.push(`READ ${name}: FAIL could not read: ${error.message}`);
  }
}

const frameText = (frame) => frame.evaluate(() => document.body.innerText);

/** Whether the frame holds an element of the marker's selector whose text contains the marker's text (any element when none is given). */
async function markerFound(frame, marker) {
  return frame.$$eval(marker.selector, (elements, text) => elements.some((element) => text === null || element.textContent.includes(text)), marker.text ?? null);
}

async function clickTab(frame, labels, tabName) {
  const buttons = await frame.$$(TAB_SELECTOR);
  await buttons[labels.indexOf(tabName)].click();
  await sleep(WAIT.settleMs);
}

/** The first button of the frame whose trimmed text and disabled state satisfy the test, or null. */
async function buttonWhere(frame, test) {
  for (const button of await frame.$$('button')) {
    const text = await button.evaluate((element) => element.textContent.trim());
    const disabled = await button.evaluate((element) => element.disabled);
    if (test(text, disabled)) return button;
  }
  return null;
}

async function readContextMenu(page, frame, labels) {
  await clickTab(frame, labels, 'Dashboard');
  let found = false;
  for (const field of await frame.$$(TEXT_FIELD)) {
    if (await field.boundingBox()) {
      await field.click({ button: 'right' });
      found = (await frame.waitForSelector('.context-menu[role=menu]', { timeout: 3000 }).catch(() => null)) !== null;
      break;
    }
  }
  const text = await frameText(frame);
  await page.keyboard.press('Escape');
  await sleep(WAIT.settleMs);
  return screenReading('contextmenu', { found, text });
}

async function readAboutModal(frame, labels) {
  await clickTab(frame, labels, 'Help');
  const aboutButton = await buttonWhere(frame, (text) => text === 'About');
  if (aboutButton) await aboutButton.click();
  await sleep(WAIT.settleMs);
  const found = await markerFound(frame, SCREENS.find((screen) => screen.name === 'aboutmodal').marker);
  const text = await frameText(frame);
  const close = await frame.$('button[aria-label="Close modal"]');
  if (close) await close.click();
  await sleep(WAIT.settleMs);
  return screenReading('aboutmodal', { found, text });
}

async function readConfirmDialog(page, frame, labels) {
  await clickTab(frame, labels, 'Dashboard');
  const deleteButton = await buttonWhere(frame, (text, disabled) => text.startsWith('Delete all workspaces') && !disabled);
  let found = false;
  let text = '';
  if (deleteButton) {
    await deleteButton.click();
    found = (await frame.waitForSelector('.confirm-card', { timeout: 3000 }).catch(() => null)) !== null;
    text = await frameText(frame);
    await page.keyboard.press('Escape');
    await sleep(WAIT.settleMs);
    if (found && (await frame.$('.confirm-card')) !== null) {
      return 'READ screen-confirmdialog: FAIL the dialog did not close on Escape';
    }
  }
  return screenReading('confirmdialog', { found, text });
}

/** One studio screen's line: the special ones act on the window as above; the rest click their tab, if any, and read the marker. */
async function readScreen(screen, page, frame, labels) {
  if (screen.name === 'contextmenu') return readContextMenu(page, frame, labels);
  if (screen.name === 'aboutmodal') return readAboutModal(frame, labels);
  if (screen.name === 'confirmdialog') return readConfirmDialog(page, frame, labels);
  if (screen.tab !== null) await clickTab(frame, labels, screen.tab);
  const found = screen.name === 'app'
    ? (await frame.$$(`nav.nav-tabs ${TAB_SELECTOR}`)).length === 8
    : await markerFound(frame, screen.marker);
  return screenReading(screen.name, { found, text: await frameText(frame) });
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const results = [];
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('READ screens-check: FAIL puppeteer-core is not installed');
    process.exit(1);
  }

  // Start the built app with the remote debugging port; its output goes to a log file, not to this console.
  const app = spawn(ELECTRON, [ROOT, `--remote-debugging-port=${DEBUG_PORT}`], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  app.stdout.on('data', (chunk) => writeFileSync(APP_LOG, chunk, { flag: 'a' }));
  app.stderr.on('data', (chunk) => writeFileSync(APP_LOG, chunk, { flag: 'a' }));

  try {
    const deadline = Date.now() + WAIT.debugPortMs;
    while (!(await debugPortAnswers())) {
      if (Date.now() > deadline) throw new Error(`no debug port on ${DEBUG_URL} within ${WAIT.debugPortMs} ms`);
      await sleep(500);
    }
    const browser = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    const page = (await browser.pages()).find((candidate) => /screens/i.test(candidate.url())) ?? (await browser.pages())[0];
    // The Screens frame: the frame that holds the tab bar; the page when none does.
    const frame = (await frameHolding(page, 'nav.nav-tabs')) ?? page;

    // The tab labels, read once before any click.
    const labels = await frame.$$eval(TAB_SELECTOR, (buttons) => buttons.map((button) => button.textContent.trim()));
    await point(results, 'screen-tabs', () => screenTabsReading({ labels }));

    // Each tab: click it, let it settle, read its frame text for the empty state and the error marker.
    const count = labels.length;
    for (let index = 0; index < count; index += 1) {
      const tabName = labels[index];
      const buttons = await frame.$$(TAB_SELECTOR);
      await buttons[index].click();
      await sleep(WAIT.settleMs);
      const active = await frame.$$eval(TAB_SELECTOR, (buttons2, cls) => buttons2.find((b) => b.classList.contains(cls))?.textContent.trim() ?? '', ACTIVE_CLASS);
      const text = await frameText(frame);
      await point(results, `screen-active-${tabName}`, () => (active === tabName
        ? `READ screen-active-${tabName}: ok`
        : `READ screen-active-${tabName}: FAIL the active tab is "${active}", not ${tabName}`));
      await point(results, `screen-empty-${tabName}`, () => screenEmptyReading(tabName, text));
      await point(results, `screen-error-${tabName}`, () => screenErrorReading(tabName, text));
    }

    // Each of the 16 studio screens, in the order of SCREENS.
    for (const screen of SCREENS) {
      await point(results, `screen-${screen.name}`, () => readScreen(screen, page, frame, labels));
    }
    browser.disconnect();
  } catch (error) {
    results.push(`READ screens-check: FAIL ${error.message}`);
  } finally {
    app.kill();
  }

  for (const line of results) console.log(line);
  process.exit(results.some((line) => line.includes(': FAIL')) ? 1 : 0);
}

main();
