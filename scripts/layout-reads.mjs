// Pure readings of the side bars of the window, from rectangles in pixels: no file, network or window access.
// layout-check.mjs reads the rectangles in the page and judges them here.

const TOLERANCE = 1;

const spread = (values) => Math.max(...values) - Math.min(...values);

/**
 * Whether the icons of one side bar sit in a row: at least two icons, on one line (tops within 1 pixel) with strictly increasing lefts.
 * Icons whose lefts are equal and whose tops differ are a column, the stock Theia layout.
 */
export function iconsInRow(rects) {
  if (rects.length < 2) { return { ok: false, reason: 'fewer than 2 icons' }; }
  const lefts = rects.map(r => r.left);
  const tops = rects.map(r => r.top);
  if (spread(lefts) <= TOLERANCE && spread(tops) > TOLERANCE) {
    return { ok: false, reason: 'icons in a column: equal left, tops differ by more than 1 pixel (the stock Theia layout)' };
  }
  if (spread(tops) > TOLERANCE) {
    return { ok: false, reason: 'the icons are not on one line: tops differ by more than 1 pixel' };
  }
  const increasing = lefts.every((left, i) => i === 0 || left > lefts[i - 1]);
  if (!increasing) { return { ok: false, reason: 'the icons are not in strictly increasing left order' }; }
  return { ok: true };
}

/**
 * Whether the bar sits at the top of its side panel (its top within 1 pixel of the panel's top) and its bottom is at or above the
 * content's top plus 1 pixel. A null content (a collapsed side panel) leaves only the top test.
 */
export function rowOnTop(barRect, panelRect, contentRect) {
  if (Math.abs(barRect.top - panelRect.top) > TOLERANCE) {
    return { ok: false, reason: 'the bar is below the top of its panel' };
  }
  if (contentRect !== null && barRect.bottom > contentRect.top + TOLERANCE) {
    return { ok: false, reason: 'the bar reaches down over the content' };
  }
  return { ok: true };
}

/** One line per side, READ <side>: ok, or READ <side>: FAIL with the reasons joined; failed is true when a side failed. */
export function layoutVerdict(reading) {
  const lines = [];
  let failed = false;
  for (const side of ['left', 'right']) {
    const { icons, bar, panel, content } = reading[side];
    const reasons = [];
    const row = iconsInRow(icons);
    if (!row.ok) { reasons.push(row.reason); }
    const top = rowOnTop(bar, panel, content);
    if (!top.ok) { reasons.push(top.reason); }
    if (reasons.length > 0) {
      failed = true;
      lines.push(`READ ${side}: FAIL ${reasons.join('; ')}`);
    } else {
      lines.push(`READ ${side}: ok`);
    }
  }
  return { lines, failed };
}
