// Helpers for the Java window check: the palette's rows, the explorer's rows and opening a folder that hides a node.

const PALETTE_ROW_SELECTOR = '.quick-input-list .monaco-list-row';
const EXPLORER_ROW_SELECTOR = '.theia-TreeNode';
const PALETTE_CUT = 60;
const PALETTE_SHOWN = 3;

/**
 * Says what the palette lists when no row holds the typed text.
 *
 * @param {{ typed: string, rows: string[] }} input the typed text and the palette rows' texts
 * @returns {string|null} null when a row holds the typed text, otherwise the message
 */
export function paletteReading({ typed, rows }) {
  const wanted = typed.toLowerCase();
  if (rows.some(text => text.toLowerCase().includes(wanted))) return null;
  const shown = rows.slice(0, PALETTE_SHOWN).map(text => text.slice(0, PALETTE_CUT));
  const listed = shown.length ? shown.join(' | ') : 'none';
  return `the palette lists no row for "${typed}"; rows: ${listed}`;
}

/**
 * Waits for the palette to list a row that holds the typed text: reads the rows, and while none holds it sleeps pollMs and reads again until limitMs has passed.
 *
 * @param {object} input the page, the typed text, and the timing: sleep(ms), pollMs, limitMs, and now() (default Date.now)
 * @returns {Promise<string|null>} null when a row holds the typed text, otherwise the message of the last reading
 */
export async function waitForPaletteRow({
  page, typed, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  pollMs = 250, limitMs = 10000, now = Date.now,
}) {
  const start = now();
  for (;;) {
    const message = paletteReading({ typed, rows: await paletteRowsOf(page) });
    if (message === null) return null;
    if (now() - start >= limitMs) return message;
    await sleep(pollMs);
  }
}

/**
 * Reads the texts of the palette rows on the page.
 *
 * @param {object} page the page
 * @returns {Promise<string[]>} the rows' texts, trimmed
 */
export async function paletteRowsOf(page) {
  return page.evaluate(selector => Array.from(document.querySelectorAll(selector),
    element => element.textContent.trim()), PALETTE_ROW_SELECTOR);
}

/**
 * Tells whether an explorer row is the named node: its text is the name, or it ends with / and the name (a compact folder row).
 *
 * @param {string} rowText the row's text
 * @param {string} name the node's name
 * @returns {boolean} whether the row is the node
 */
export function rowMatches(rowText, name) {
  const text = rowText.trim();
  return text === name || text.endsWith(`/${name}`);
}

/**
 * Looks through the explorer rows in page order for the named node and lists the collapsed folder toggles.
 *
 * @param {Array<{text: string, box: object, toggle: object|null}>} rows the rows in page order
 * @param {string} name the node's name
 * @returns {{point: {x: number, y: number}|null, toggles: Array<{x: number, y: number}>}} the centre of the node's row, and the collapsed toggles top-down
 */
export function scanRows(rows, name) {
  const found = rows.find(row => rowMatches(row.text, name));
  const point = found ? centreOf(found.box) : null;
  const toggles = rows
    .filter(row => row.toggle && row.toggle.collapsed)
    .map(row => row.toggle)
    .sort((a, b) => a.y - b.y)
    .map(centreOf);
  return { point, toggles };
}

/**
 * Clicks the named explorer node, opening collapsed folders on the way up to a number of rounds.
 *
 * The toggle is the element with the class theia-ExpansionToggle; it is collapsed when it also has the class theia-mod-collapsed
 * (Theia: tree-widget.js renderExpansionToggle, widget.js EXPANSION_TOGGLE_CLASS and COLLAPSED_CLASS).
 *
 * @param {{page: object, name: string, sleep: function, settleMs: number, rounds?: number}} options the page, the node, the wait and the rounds
 * @returns {Promise<void>} resolves once the node is clicked
 */
export async function clickRevealedNode({ page, name, sleep, settleMs, rounds = 8 }) {
  for (let round = 0; round < rounds; round += 1) {
    const rows = await page.evaluate(selector => Array.from(document.querySelectorAll(selector), element => {
      const box = element.getBoundingClientRect();
      const toggleElement = element.querySelector('.theia-ExpansionToggle');
      let toggle = null;
      if (toggleElement) {
        const toggleBox = toggleElement.getBoundingClientRect();
        toggle = {
          x: toggleBox.x,
          y: toggleBox.y,
          width: toggleBox.width,
          height: toggleBox.height,
          collapsed: toggleElement.classList.contains('theia-mod-collapsed'),
        };
      }
      return {
        text: element.innerText.trim(),
        box: { x: box.x, y: box.y, width: box.width, height: box.height },
        toggle,
      };
    }), EXPLORER_ROW_SELECTOR);
    const { point, toggles } = scanRows(rows, name);
    if (point) {
      await page.mouse.click(point.x, point.y);
      await sleep(settleMs);
      return;
    }
    if (toggles.length === 0) {
      throw new Error(`explorer node ${name} not found (no collapsed folder is left to open)`);
    }
    await page.mouse.click(toggles[0].x, toggles[0].y);
    await sleep(settleMs);
  }
  throw new Error(`explorer node ${name} not found after ${rounds} openings`);
}

// The centre of a box.
function centreOf(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
