// Tabs check: starts the jawata-ide window, reads the back and forward toolbar buttons, double-clicks the first editor tab twice and reads whether the editor area
// is maximized before, after the first and after the second double-click, and judges the reading with tabsVerdict of tabs-reads.mjs. Run with node.
// The window run belongs to the test staff. Written and syntax-checked, never run by the developer seat.
// When a reading is FAIL it also prints a probe of the click and dblclick events that reached the page and the console and page errors seen since the shell appeared.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appFailureBlock, electronLaunchArguments, pageChoice, shellFailureBlock } from './window-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';
import { tabsVerdict, formatConsoleLines, formatProbeLines, formatHandlerLine, formatMaximizedLine, formatDisplayLine, formatParentLines, maximizedFrom, formatReadingsLine, formatAreaMatchesLine } from './tabs-reads.mjs';
import { TOOLBAR_BUTTONS } from '../packages/jawata-panels/src/browser/toolbar-style.js';

const SEL = {
  shell: '#theia-app-shell',
  area: '#theia-main-content-panel',
  tab: '#theia-main-content-panel .lm-TabBar-tab',
};
const WAIT = {
  debugPortMs: 120000,
  shellMs: 120000,
  settleMs: 500,
  layoutMs: 3000,
  tabMs: 500,
};
const DEBUG_PORT = 9345;
const VIEWPORT = { width: 1280, height: 800 };
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const APP_LOG = '/tmp/28l-ide-window-home/tabs-app.log';
const SHOT = '/tmp/28l-ide-window-home/tabs.png';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function importPuppeteer() {
  try {
    return await import('puppeteer-core');
  } catch {
    return null;
  }
}

async function waitFor(check, ms, what) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await check()) return;
    await sleep(WAIT.settleMs);
  }
  throw new Error(`timed out after ${ms} ms waiting for ${what}`);
}

async function jsonVersionAnswers() {
  try {
    const response = await fetch(`${DEBUG_URL}/json/version`);
    return response.ok;
  } catch {
    return false;
  }
}

// Runs in the page: the width and height of each toolbar button in pixels, or null when the button is not found.
function readButtons(ids) {
  return Object.fromEntries(ids.map((id) => {
    const element = document.querySelector(`.toolbar-item[data-id="${id}"]`);
    if (element === null) return [id, null];
    const r = element.getBoundingClientRect();
    return [id, { width: r.width, height: r.height }];
  }));
}

// Runs in the page: one flag per element that matches the area selector, true when that element carries the class theia-maximized.
function readMaximizedFlags(areaSelector) {
  return Array.from(document.querySelectorAll(areaSelector), (el) => el.classList.contains('theia-maximized'));
}

// Runs in the page: the tag and id of the first editor tab and whether its ondblclick is a function, or null when there is no such tab.
function readTabHandler(tabSelector) {
  const tab = document.querySelector(tabSelector);
  if (tab === null) return null;
  return { target: tab.tagName.toLowerCase() + '#' + (tab.id || ''), ondblclick: typeof tab.ondblclick === 'function' ? 'function' : 'none' };
}

// Runs in the page: the tags of every element that carries the class theia-maximized, each as <tag>#<id>.<first class>.
function readMaximizedTags() {
  return Array.from(document.querySelectorAll('.theia-maximized'), (el) => el.tagName.toLowerCase() + '#' + (el.id || '') + '.' + ((el.classList && el.classList[0]) || ''));
}

// Runs in the page: the computed display of the div that is a direct child of body with inline position fixed and z-index 2000, or null when none is found.
function readMaximizeDisplay() {
  const el = Array.from(document.body.children).find((child) => child.tagName === 'DIV' && child.style.position === 'fixed' && child.style.zIndex === '2000');
  return el === undefined ? null : getComputedStyle(el).display;
}

// Runs in the page: the <tag>#<id> of the parent of the element at the selector, or null when the element or its parent is not found.
function readMainParent(areaSelector) {
  const area = document.querySelector(areaSelector);
  if (area === null || area.parentElement === null) return null;
  const parent = area.parentElement;
  return parent.tagName.toLowerCase() + '#' + (parent.id || '');
}

// Runs in the page: records every click and dblclick that reaches the document, in the capture phase, into window.__tabsProbe.
function installProbe() {
  window.__tabsProbe = [];
  for (const type of ['click', 'dblclick']) {
    document.addEventListener(type, (event) => {
      const el = event.target;
      const id = el.id || '';
      const cls = (el.classList && el.classList[0]) || '';
      window.__tabsProbe.push({ type: event.type, detail: event.detail, target: el.tagName.toLowerCase() + '#' + id + '.' + cls });
    }, true);
  }
}

// Runs in the page: the same description as installProbe gives for the element at the point, or the text 'nothing' when there is none.
function describePoint(x, y) {
  const el = document.elementFromPoint(x, y);
  if (el === null) return 'nothing';
  const id = el.id || '';
  const cls = (el.classList && el.classList[0]) || '';
  return el.tagName.toLowerCase() + '#' + id + '.' + cls;
}

async function main() {
  if (!existsSync(ELECTRON)) {
    console.log(`tabs check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('tabs check: puppeteer-core cannot be imported');
    return 2;
  }

  mkdirSync(dirname(APP_LOG), { recursive: true });
  const logFd = openSync(APP_LOG, 'w');
  const folders = makeRunFolders('/tmp');
  const child = spawn(ELECTRON, [...electronLaunchArguments(ROOT, DEBUG_PORT, folders.profile), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env: { ...process.env, HOME: folders.home } });
  closeSync(logFd);
  let ended = null;
  child.on('exit', (code, signal) => { ended = { code, signal }; });

  try {
    try {
      await waitFor(async () => ended !== null || (await jsonVersionAnswers()), WAIT.debugPortMs, `${DEBUG_URL}/json/version`);
      if (ended !== null) throw new Error(`the app ended before ${DEBUG_URL}/json/version answered`);
    } catch (error) {
      for (const line of appFailureBlock(ended ? ended.code : null, ended ? ended.signal : null, readFileSync(APP_LOG, 'utf8'))) console.log(line);
      throw error;
    }
    const browser = await puppeteer.default.connect({ browserURL: DEBUG_URL });
    const pages = await browser.pages();
    const index = pageChoice(pages.map((p) => p.url()));
    if (index === -1) {
      const all = [];
      for (const p of pages) all.push({ url: p.url(), title: await p.title() });
      for (const line of shellFailureBlock(all, [])) console.log(line);
      await browser.disconnect();
      return 1;
    }
    const page = pages[index];
    try {
      await page.waitForSelector(SEL.shell, { timeout: WAIT.shellMs });
      const messages = [];
      page.on('console', (message) => {
        const type = message.type();
        if (type === 'error' || type === 'warning') messages.push({ type, text: message.text() });
      });
      page.on('pageerror', (error) => { messages.push({ type: 'pageerror', text: error.message }); });
      await page.setViewport(VIEWPORT);
      await sleep(WAIT.layoutMs);

      const buttons = await page.evaluate(readButtons, TOOLBAR_BUTTONS);
      const beforeFlags = await page.evaluate(readMaximizedFlags, SEL.area);
      const before = maximizedFrom(beforeFlags);
      let matchCount = beforeFlags.length;
      const parentBefore = await page.evaluate(readMainParent, SEL.area);
      const hasTab = (await page.$(SEL.tab)) !== null;

      let afterFirst = null;
      let afterSecond = null;
      let handlerBefore = null;
      let maximizedFirst = [];
      let maximizedSecond = [];
      let displayAfterFirst = null;
      let parentAfterFirst = null;
      const events = [];
      if (hasTab) {
        await page.evaluate(installProbe);
        handlerBefore = await page.evaluate(readTabHandler, SEL.tab);
        const box = await (await page.$(SEL.tab)).boundingBox();
        events.push({ type: 'point', detail: 0, target: await page.evaluate(describePoint, box.x + box.width / 2, box.y + box.height / 2) });
        await page.click(SEL.tab, { count: 2 });
        await sleep(WAIT.tabMs);
        const afterFirstFlags = await page.evaluate(readMaximizedFlags, SEL.area);
        afterFirst = maximizedFrom(afterFirstFlags);
        matchCount = afterFirstFlags.length;
        maximizedFirst = await page.evaluate(readMaximizedTags);
        displayAfterFirst = await page.evaluate(readMaximizeDisplay);
        parentAfterFirst = await page.evaluate(readMainParent, SEL.area);
        await page.click(SEL.tab, { count: 2 });
        await sleep(WAIT.tabMs);
        afterSecond = maximizedFrom(await page.evaluate(readMaximizedFlags, SEL.area));
        maximizedSecond = await page.evaluate(readMaximizedTags);
        const probed = await page.evaluate(() => window.__tabsProbe);
        events.push(...probed);
      }

      const readings = {
        back: buttons[TOOLBAR_BUTTONS[0]],
        forward: buttons[TOOLBAR_BUTTONS[1]],
        before: hasTab ? before : null,
        afterFirst,
        afterSecond,
      };
      const result = tabsVerdict(readings);
      console.log(formatReadingsLine(readings.before, readings.afterFirst, readings.afterSecond));
      console.log(formatAreaMatchesLine(matchCount));
      for (const line of result.lines) console.log(line);
      if (result.failed) {
        for (const line of formatProbeLines(events)) console.log(line);
        console.log(formatHandlerLine(handlerBefore));
        console.log(formatMaximizedLine('first', maximizedFirst));
        console.log(formatMaximizedLine('second', maximizedSecond));
        console.log(formatDisplayLine(displayAfterFirst));
        for (const line of formatParentLines(parentBefore, parentAfterFirst)) console.log(line);
        for (const line of formatConsoleLines(messages)) console.log(line);
      }
      try {
        await page.screenshot({ path: SHOT });
        console.log(`tabs check: screenshot at ${SHOT}`);
      } catch {
        // a screenshot that cannot be taken must not change the verdict
      }
      await browser.disconnect();
      return result.failed ? 1 : 0;
    } catch (error) {
      await browser.disconnect();
      throw error;
    }
  } finally {
    child.kill();
    try {
      await waitFor(async () => ended !== null, 10000, 'the app to end');
    } catch {
      child.kill('SIGKILL');
      await sleep(WAIT.settleMs);
    }
    removeRunFolders(folders);
  }
}

main().then(
  (code) => { process.exitCode = code; },
  (error) => { console.log(`tabs check: ${error.message}`); process.exitCode = 1; },
);
