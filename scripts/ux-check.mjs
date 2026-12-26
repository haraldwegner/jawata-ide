// The window check of the ux pass: launches the app as comments-check does (stand-in agents only, a fresh HOME and profile under /tmp),
// reads each point from the page, judges it with the pure readers of ux-reads.mjs, prints the twelve READ lines, takes the
// screenshots into /tmp/28l-ux-u1/ and exits 1 on any FAIL. Written in this stage, not run: the test manager runs it.
// Selectors marked "inferred" are read from the app's structure, not from a run; the first run of the test manager settles them.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { READ_NAMES, leftRowReading, backgroundReading, titleAboutReading, explorerReading, removedNamesReading, formatReading, themeReading, markdownReading, wizardTextReading, sprintReading, headingReading, tabColourReading, uxLaunchEnvironment, diagLine, menuItemIn, markdownDiagLine, wizardDiagLine, wizardPageOf, wizardTitledButtonsOf, paintedColour, screensErrorReading, screensButtonsReading, wizardTitlesReading } from './ux-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { commentsLaunchArguments, frameWithButton, readDialogs, readDialogRows, readDialogButtons, dialogAction, pathFieldIn, dialogPathParts, treeRowIn, acceptButtonIn, dialogClosed, unfoldScreensView, openExplorer } from './comments-reads.mjs';
import { WIZARD_COMMAND_LABEL } from './wizard-reads.mjs';
import { makeRunFolders, removeRunFolders } from './window-profile.mjs';
import { appFailureBlock, pageChoice, shellFailureBlock } from './window-reads.mjs';

const SHOTS = '/tmp/28l-ux-u1';
const APP_LOG = join(SHOTS, 'ux-app.log');
const DEBUG_PORT = 9346;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, shellMs: 120000, settleMs: 500, startMs: 3000, docMs: 15000, dialogMs: 1500 };

// The wizard part of a view container, given its selector: the same method as unfoldScreensView in comments-reads.mjs.
const PART_HEADER_SELECTOR = '.theia-view-container-part-header';
const COLLAPSED_CLASS = 'collapsed';

async function unfoldWizardView(page, partSelector) {
  const state = await page.evaluate(
    (sel, folded) => {
      const part = document.querySelector(sel);
      return { found: part !== null, collapsed: part !== null && part.classList.contains(folded) };
    },
    partSelector,
    COLLAPSED_CLASS,
  );
  if (!state.found) return 'absent';
  if (!state.collapsed) return 'none';
  await page.evaluate(
    (sel, header) => {
      document.querySelector(sel)?.querySelector(header)?.click();
    },
    partSelector,
    PART_HEADER_SELECTOR,
  );
  return 'click';
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function importPuppeteer() {
  try {
    return await import('puppeteer-core');
  } catch {
    return null;
  }
}

async function jsonVersionAnswers() {
  try {
    return (await fetch(`${DEBUG_URL}/json/version`)).ok;
  } catch {
    return false;
  }
}

/** Runs one reading; a page that cannot be read is a FAIL line, not a stop, so the other readings still print. */
async function point(results, name, reading) {
  try {
    results.push(await reading());
  } catch (error) {
    results.push(`READ ${name}: FAIL could not read: ${error.message}`);
  }
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const puppeteer = await importPuppeteer();
  if (!puppeteer) {
    console.log('ux check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`ux check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }

  const folders = makeRunFolders('/tmp');
  let child = null;
  let ended = null;
  let logFd = null;
  try {
    // (1) the app environment: HOME at the run's home, PATH at one stand-in folder; a real agent program on it is refused.
    const standIn = makeStandInPath(folders.home);
    let env;
    try {
      assertNoRealAgent(standIn, standIn);
      env = uxLaunchEnvironment(process.env, { home: folders.home, standIn });
    } catch (error) {
      console.log(`ux check: could not start the app environment: ${error.message}`);
      return 1;
    }

    // (2) the app, with the debug port; the log goes into the screenshots folder
    logFd = openSync(APP_LOG, 'w');
    child = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, null), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    logFd = null;
    child.on('exit', (code, signal) => { ended = { code, signal }; });
    const until = Date.now() + WAIT.debugPortMs;
    while (ended === null && !(await jsonVersionAnswers())) {
      if (Date.now() > until) throw new Error(`timed out waiting for ${DEBUG_URL}/json/version`);
      await sleep(WAIT.settleMs);
    }
    if (ended !== null) {
      for (const line of appFailureBlock(ended.code, ended.signal, readFileSync(APP_LOG, 'utf8'))) console.log(line);
      return 1;
    }

    const browser = await puppeteer.default.connect({ browserURL: DEBUG_URL });
    const pages = await browser.pages();
    const index = pageChoice(pages.map((p) => p.url()));
    if (index === -1) {
      const all = [];
      for (const p of pages) all.push({ url: p.url(), title: await p.title() });
      for (const line of shellFailureBlock(all, [])) console.log(line);
      await browser.disconnect();
      console.log('READ ux-1: FAIL could not find the window');
      return 1;
    }
    const page = pages[index];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);

    const results = [];
    const pressKey = async (key) => { await page.keyboard.press(key); await sleep(WAIT.settleMs); };
    const typePalette = async (text) => {
      await pressKey('F1');
      await page.keyboard.type(text);
      await sleep(WAIT.settleMs);
    };
    // The boxes of the menu items and the mouse click at a box's centre: the Lumino menu reacts to the mouse, not to a key.
    const boxesOf = (selector) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => {
      const b = e.getBoundingClientRect();
      return { text: (e.innerText || e.textContent || '').trim(), x: b.x, y: b.y, width: b.width, height: b.height };
    }), selector);
    const clickBox = (box) => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    // Every frame of the page: its body text, the text of its buttons and its titled buttons ({ text, title }), read once per call.
    const readFrames = async () => {
      const read = [];
      for (const frame of page.frames()) {
        let text;
        try {
          text = await frame.evaluate(() => (document.body ? document.body.innerText : ''));
        } catch {
          text = 'unreadable';
        }
        let buttons;
        try {
          buttons = await frame.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.innerText.trim()));
        } catch {
          buttons = [];
        }
        let titled;
        try {
          titled = await frame.evaluate(() => [...document.querySelectorAll('button')].map((b) => ({ text: b.innerText, title: b.getAttribute('title') ?? '' })));
        } catch {
          titled = [];
        }
        read.push({ id: frame.name() || frame.url().slice(0, 60), text, buttons, titled });
      }
      return read;
    };

    // ux-1: the left icon row, every tab shown and no overflow menu (inferred selectors)
    // The state of the left side bar, read in one evaluate: the shape diagLine prints.
    const leftSideState = (p) => p.evaluate(() => {
      const boxOf = (el) => {
        if (!el) return null;
        const s = getComputedStyle(el);
        return { width: el.offsetWidth, height: el.offsetHeight, display: s.display, visibility: s.visibility, position: s.position };
      };
      const panel = document.querySelector('#theia-left-content-panel');
      return {
        panel: panel ? { width: panel.offsetWidth, height: panel.offsetHeight, style: panel.getAttribute('style') } : null,
        strip: boxOf(document.querySelector('#theia-left-content-panel .jawata-sidebar-strip')),
        bar: boxOf(document.querySelector('.lm-TabBar.theia-app-left')),
        tabs: [...document.querySelectorAll('.lm-TabBar.theia-app-left .lm-TabBar-tab')].map((t) => ({
          id: t.id,
          label: t.textContent.trim(),
          hidden: t.classList.contains('lm-mod-invisible'),
          width: t.offsetWidth,
          height: t.offsetHeight,
        })),
      };
    });
    await point(results, 'ux-1', async () => {
      const start = await leftSideState(page);
      await openExplorer(page);
      await sleep(WAIT.settleMs);
      const afterExplorer = await leftSideState(page);
      console.log(diagLine({ start, afterExplorer }));
      const overflowShown = await page.evaluate(() => !!document.querySelector('#theia-left-content-panel .lm-TabBar-toolbar button:not(.lm-mod-hidden)'));
      return leftRowReading({
        tabs: start.tabs.map((t) => ({ label: t.label, hidden: t.hidden })),
        overflowShown,
      });
    });

    // ux-2: the colours of the left and bottom panels against the main panel
    // The colour painted at the middle of a panel: the element elementFromPoint finds there and its ancestors, nearest first, through paintedColour.
    // A panel with no height is 'not shown'.
    const paintedAt = async (sel) => {
      const chain = await page.evaluate((s) => {
        const panel = document.querySelector(s);
        if (!panel) return null;
        const box = panel.getBoundingClientRect();
        if (box.height === 0) return null;
        let node = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        const colours = [];
        while (node) {
          colours.push(getComputedStyle(node).backgroundColor);
          node = node.parentElement;
        }
        return colours;
      }, sel);
      return chain === null ? 'not shown' : paintedColour(chain);
    };
    // The terminal is opened through the menu bar (Terminal, New Terminal) first, so that the bottom panel has an element for the reading below.
    let terminalOpened = true;
    try {
      const terminalMenu = menuItemIn(await boxesOf('.lm-MenuBar-item'), 'Terminal');
      if (terminalMenu === null) throw new Error('the menu bar has no Terminal item');
      await clickBox(terminalMenu);
      await sleep(WAIT.settleMs);
      const newTerminal = menuItemIn(await boxesOf('.lm-Menu-item'), 'New Terminal');
      if (newTerminal === null) throw new Error('the Terminal menu has no New Terminal item');
      await clickBox(newTerminal);
      try {
        await page.waitForSelector('#theia-bottom-content-panel .terminal-container, #theia-bottom-content-panel .xterm', { timeout: WAIT.docMs });
        await sleep(WAIT.settleMs);
      } catch {
        terminalOpened = false;
        console.log('DIAG ux-2: no terminal element appeared within 15 seconds');
      }
    } catch (error) {
      terminalOpened = false;
      console.log(`DIAG ux-2: the terminal did not open: ${error.message}`);
    }
    await point(results, 'ux-2', async () => backgroundReading({
      main: await paintedAt('#theia-main-content-panel'),
      left: await paintedAt('#theia-left-content-panel'),
      bottom: await paintedAt('#theia-bottom-content-panel'),
      terminalOpened,
    }));

    // ux-5: the slot image, the welcome page and the About dialog, the version line (inferred selectors for the two pages)
    await point(results, 'ux-5', async () => {
      const slotImage = await page.evaluate(() => getComputedStyle(document.querySelector('#theia\\:icon')).backgroundImage);
      const welcome = await page.evaluate(() => {
        const w = document.querySelector('.theia-welcome-page, #theia-main-content-panel');
        return { mark: !!w?.querySelector('img, svg'), letterTile: !!w?.querySelector('svg text'), text: w ? w.innerText : '' };
      });
      await pressKey('Escape');
      await typePalette('About');
      await pressKey('Enter');
      const about = await page.evaluate(() => {
        const d = document.querySelector('.dialogBlock, .dialog');
        return { mark: !!d?.querySelector('img, svg'), letterTile: !!d?.querySelector('svg text'), text: d ? d.innerText : '' };
      });
      await pressKey('Escape');
      const packageVersion = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
      return titleAboutReading({ slotImage, packageVersion, welcome, about });
    });

    // ux-9: at first start the Explorer shows; a click on its active tab folds the left side bar; the bar's width, the editor's width
    // and the right bar are read with it folded; Ctrl+B brings the bar back and the left tabs are read in their row.
    await point(results, 'ux-9', async () => {
      const first = await page.evaluate(() => ({
        content: document.querySelector('#theia-left-content-panel').innerText.trim().length,
        explorerShown: !!document.querySelector('.lm-TabBar.theia-app-left .lm-mod-current'),
      }));
      const explorerCurrent = await page.evaluate(() => !!document.querySelector('#shell-tab-explorer-view-container.lm-mod-current'));
      if (explorerCurrent) await page.click('#shell-tab-explorer-view-container');
      await sleep(WAIT.settleMs);
      const folded = await page.evaluate(() => {
        const split = document.querySelector('#theia-left-right-split-panel');
        const handles = split ? [...split.children].filter((c) => c.classList.contains('lm-SplitPanel-handle') && !c.classList.contains('lm-mod-hidden')) : [];
        return {
          leftHiddenWidth: document.querySelector('#theia-left-content-panel').offsetWidth,
          editorHidden: document.querySelector('#theia-main-content-panel').offsetWidth,
          innerWidth: window.innerWidth,
          rightBarWidth: document.querySelector('#theia-right-content-panel')?.offsetWidth ?? 0,
          margins: window.innerWidth - (split ? split.offsetWidth : 0) + handles.reduce((sum, h) => sum + h.offsetWidth, 0),
        };
      });
      await page.keyboard.down('Control');
      await page.keyboard.press('b');
      await page.keyboard.up('Control');
      await sleep(WAIT.settleMs);
      const tabsAfterToggle = await page.evaluate(() => [...document.querySelectorAll('.lm-TabBar.theia-app-left .lm-TabBar-tab')].map((t) => ({
        label: t.textContent.trim(),
        hidden: t.classList.contains('lm-mod-invisible'),
        top: t.getBoundingClientRect().top,
        width: t.offsetWidth,
        height: t.offsetHeight,
      })));
      return explorerReading({
        explorerShown: first.explorerShown,
        leftHasContent: first.content > 0,
        ...folded,
        tabsAfterToggle,
      });
    });

    // ux-removed: the status bar, the right side bar's tabs and menu, the left side bar's tabs and menu
    await point(results, 'ux-removed', async () => removedNamesReading({
      statusBar: await page.evaluate(() => document.querySelector('#theia-statusBar')?.textContent ?? ''),
      rightBar: await page.evaluate(() => document.querySelector('.lm-TabBar.theia-app-right')?.textContent ?? ''),
      leftBar: await page.evaluate(() => document.querySelector('.lm-TabBar.theia-app-left')?.textContent ?? ''),
    }));

    // ux-format: the Open pop-up of the Comments tab, its Format list (inferred selectors)
    await point(results, 'ux-format', async () => {
      if ((await unfoldScreensView(page)) === 'click') await sleep(WAIT.settleMs);
      const tabFrame = await frameWithButton(page, 'Comments');
      if (tabFrame === null) throw new Error('no frame holds the Comments button');
      await tabFrame.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Comments')?.click());
      await sleep(WAIT.settleMs);
      const openFrame = await frameWithButton(page, 'Open…');
      if (openFrame === null) throw new Error('no frame holds the Open… button');
      await openFrame.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Open…')?.click());
      await sleep(WAIT.dialogMs);
      // The Format list of Theia's open dialog: the select of node_modules/@theia/filesystem/lib/browser/file-dialog/file-dialog-tree-filters-renderer.js
      // (doRender, lines 43-49, the select at line 48) with the class theia-FileTreeFiltersList (its constant, line 20); its options are the formats.
      const formatItems = await page.evaluate(() => [...document.querySelectorAll('select.theia-FileTreeFiltersList option')].map((o) => o.textContent.trim()));
      const cancel = (await readDialogButtons(page)).find((b) => b.text.trim() === 'Cancel');
      if (cancel) {
        await page.mouse.click(cancel.x + cancel.width / 2, cancel.y + cancel.height / 2);
      } else {
        await pressKey('Escape');
      }
      return formatReading({ formatItems });
    });

    // ux-theme: the colour theme picker rows (inferred selectors)
    await point(results, 'ux-theme', async () => {
      await typePalette('Preferences: Color Theme');
      await pressKey('Enter');
      const rows = await page.evaluate(() => [...document.querySelectorAll('.quick-input-list .monaco-list-row')].map((r) => r.textContent.trim()));
      await pressKey('Escape');
      return themeReading({ rows });
    });

    // ux-markdown: note.md is written into the run's home and opened through File > Open File…, in the in-app Open pop-up the way
    // comments-check.mjs drives it; a failed step names itself in the FAIL line; then the language item of the open editor is read.
    await point(results, 'ux-markdown', async () => {
      const notePath = join(folders.home, 'note.md');
      writeFileSync(notePath, '# note\n');
      const waitStep = async (check, step) => {
        const until = Date.now() + WAIT.docMs;
        while (Date.now() < until) {
          if (await check()) return;
          await sleep(WAIT.settleMs);
        }
        const visible = await page.evaluate(() => document.querySelector('.quick-input-widget, #theia-dialog-shell, .dialogOverlay')?.innerText ?? '');
        console.log(markdownDiagLine(visible));
        throw new Error(`the Open File step did not finish: ${step}`);
      };
      // File is opened through the menu bar, each item clicked at its centre (boxesOf and clickBox are defined in main).
      const fileItem = menuItemIn(await boxesOf('.lm-MenuBar-item'), 'File');
      if (fileItem === null) throw new Error('the menu bar has no File item');
      await clickBox(fileItem);
      await sleep(WAIT.settleMs);
      const openItem = menuItemIn(await boxesOf('.lm-Menu-item'), 'Open File');
      if (openItem === null) throw new Error('the File menu has no Open File item');
      await clickBox(openItem);
      await sleep(WAIT.dialogMs);
      await waitStep(async () => {
        const modals = await readDialogs(page);
        const action = dialogAction(modals);
        if (action === 'toggle') {
          await page.click('.theia-LocationInputToggle');
          await sleep(WAIT.settleMs);
          return false;
        }
        if (action === 'type') {
          await page.focus(pathFieldIn(modals));
          return true;
        }
        return false;
      }, 'the Open pop-up path field');
      const dialogFolder = dialogPathParts(notePath).folder;
      const dialogName = dialogPathParts(notePath).name;
      await page.keyboard.down('Control');
      await page.keyboard.press('a');
      await page.keyboard.up('Control');
      await page.keyboard.type(dialogFolder);
      await sleep(WAIT.settleMs);
      await page.keyboard.press('Enter');
      await sleep(WAIT.dialogMs);
      let row = null;
      await waitStep(async () => {
        row = treeRowIn(await readDialogRows(page), dialogName);
        return row !== null;
      }, 'the file row of note.md in the Open pop-up');
      await page.mouse.click(row.x, row.y);
      let accept = null;
      await waitStep(async () => {
        accept = acceptButtonIn(await readDialogButtons(page));
        return accept !== null;
      }, 'the Open button of the Open pop-up');
      await page.mouse.click(accept.x, accept.y);
      await waitStep(async () => dialogClosed(await readDialogs(page)), 'the Open pop-up to close');
      await sleep(WAIT.startMs);
      return markdownReading({
        languageItem: await page.evaluate(() => document.querySelector('#theia-statusBar .language-status, #theia-statusBar')?.textContent.trim() ?? ''),
      });
    });

    // ux-wizard: the wizard command, then the text and the buttons of the frame that holds the wizard
    await point(results, 'ux-wizard', async () => {
      const WIZARD_SELECTOR = '.theia-view-container .part[id$=":jawataChat.wizard"]';
      // The other parts of the wizard's view fold first, so the accordion has room for the wizard part.
      const folded = await page.evaluate((sel, header) => {
        const wizard = document.querySelector(sel);
        if (!wizard || !wizard.parentElement) return 0;
        let n = 0;
        for (const sib of [...wizard.parentElement.children]) {
          if (sib === wizard || !sib.classList.contains('part') || sib.classList.contains('collapsed') || sib.id.endsWith(':jawataChat.wizard')) continue;
          sib.querySelector(header)?.click();
          n += 1;
        }
        return n;
      }, WIZARD_SELECTOR, PART_HEADER_SELECTOR);
      if (folded > 0) await sleep(WAIT.settleMs);
      if ((await unfoldWizardView(page, WIZARD_SELECTOR)) === 'click') await sleep(WAIT.settleMs);
      let frames = await readFrames();
      const until = Date.now() + WAIT.docMs;
      while (!frames.some((f) => f.buttons.includes('Install or update jawata')) && Date.now() < until) {
        await sleep(WAIT.settleMs);
        frames = await readFrames();
      }
      console.log(wizardDiagLine(frames));
      return wizardTextReading(wizardPageOf(frames));
    });

    // ux-wizard-titles: the titles of the two wizard buttons, in the frame that holds the Install or update jawata button
    await point(results, 'ux-wizard-titles', async () => {
      const until = Date.now() + WAIT.docMs;
      let frames = await readFrames();
      while (wizardTitledButtonsOf(frames).length === 0 && Date.now() < until) {
        await sleep(WAIT.settleMs);
        frames = await readFrames();
      }
      const chosen = wizardTitledButtonsOf(frames);
      console.log(`DIAG ux-wizard-titles: ${JSON.stringify(chosen)}`);
      return wizardTitlesReading({ buttons: chosen });
    });

    // ux-sprint: the view part names (inferred selectors)
    await point(results, 'ux-sprint', async () => sprintReading({
      parts: await page.evaluate(() => [...document.querySelectorAll('.theia-view-container .part .header .label, .theia-view-container .part .title')].map((e) => e.textContent.trim())),
    }));

    // ux-heading: the Screens heading (inferred selector)
    await point(results, 'ux-heading', async () => {
      if ((await unfoldScreensView(page)) === 'click') await sleep(WAIT.settleMs);
      const until = Date.now() + WAIT.docMs;
      let frame = null;
      while (frame === null && Date.now() < until) {
        frame = await frameWithButton(page, 'Comments');
        if (frame === null) await sleep(WAIT.settleMs);
      }
      if (frame === null) return headingReading({ heading: '' });
      return headingReading({ heading: await frame.evaluate(() => document.querySelector('h1')?.textContent ?? '') });
    });

    // The Screens frame of ux-screens-error and ux-screens-buttons: unfolded and found as ux-heading finds it, by its Comments button.
    const screensFrame = async () => {
      if ((await unfoldScreensView(page)) === 'click') await sleep(WAIT.settleMs);
      const until = Date.now() + WAIT.docMs;
      let frame = null;
      while (frame === null && Date.now() < until) {
        frame = await frameWithButton(page, 'Comments');
        if (frame === null) await sleep(WAIT.settleMs);
      }
      return frame;
    };

    // ux-screens-error: the Screens frame's text shows no engine-call failure words
    await point(results, 'ux-screens-error', async () => {
      const frame = await screensFrame();
      if (frame === null) return 'READ ux-screens-error: FAIL no frame holds the Comments button';
      return screensErrorReading({ frameText: await frame.evaluate(() => document.body.innerText) });
    });

    // ux-screens-buttons: the Screens frame's buttons are not in the browser's default grey
    await point(results, 'ux-screens-buttons', async () => {
      const frame = await screensFrame();
      if (frame === null) return 'READ ux-screens-buttons: FAIL no frame holds the Comments button';
      return screensButtonsReading({
        buttons: await frame.evaluate(() => [...document.querySelectorAll('button')].map((b) => ({ text: b.innerText.trim(), background: getComputedStyle(b).backgroundColor }))),
      });
    });

    // ux-tabs: the Screens tab buttons' colours (inferred selector)
    await point(results, 'ux-tabs', async () => tabColourReading({
      button: await page.evaluate(() => {
        const b = document.querySelector('.screen button');
        const s = b ? getComputedStyle(b) : null;
        return { background: s ? s.backgroundColor : '', color: s ? s.color : '' };
      }),
      panel: await page.evaluate(() => {
        const s = getComputedStyle(document.querySelector('#theia-main-content-panel'));
        return { background: s.backgroundColor, color: s.color };
      }),
    }));

    // the lines in the order of READ_NAMES, the screenshot, and the exit code
    const byName = new Map(READ_NAMES.map((name) => [name, `READ ${name}: FAIL no reading was printed`]));
    for (const line of results) {
      const name = line.slice('READ '.length).split(':')[0];
      byName.set(name, line);
    }
    for (const name of READ_NAMES) console.log(byName.get(name));
    const shot = join(SHOTS, 'ux-window.png');
    await page.screenshot({ path: shot });
    console.log(`screenshot: ${shot}`);
    await browser.disconnect();
    return [...byName.values()].some((line) => line.includes(': FAIL ')) ? 1 : 0;
  } finally {
    if (child && ended === null) {
      child.kill();
      await sleep(WAIT.settleMs);
      if (ended === null) child.kill('SIGKILL');
    }
    removeRunFolders(folders);
  }
}

process.exitCode = await main();
