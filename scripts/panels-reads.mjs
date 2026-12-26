// Pure judgement of the panels reading: the corner radius, whether the element clips its content, and the visible gap between the areas.
// A reading is { radius, clips, gap } in pixels (gap null when no visible neighbour was measured), or null when the element was not found.
// A rect is { left, top, right, bottom } in pixels, or null.
import { AREAS } from '../packages/jawata-panels/src/browser/panels-style.js';

export const MIN_RADIUS_PX = 6;
export const MIN_GAP_PX = 2;

// The areas each area is measured against: the editor is next to the three others; each of the others is next to the editor only.
export const NEIGHBOURS = {
  'editor': ['left side bar', 'right side bar', 'bottom panel'],
  'left side bar': ['editor'],
  'right side bar': ['editor'],
  'bottom panel': ['editor'],
};

const isEmpty = (rect) => !rect || !(rect.right - rect.left > 0) || !(rect.bottom - rect.top > 0);

/**
 * The visible gap between two rects in pixels: the horizontal distance when their vertical ranges overlap, else the vertical distance when their
 * horizontal ranges overlap (negative when they overlap by that much), else null. Null when either rect is null or empty.
 */
export function gapBetween(a, b) {
  if (isEmpty(a) || isEmpty(b)) return null;
  const verticalOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (verticalOverlap > 0) return Math.max(b.left - a.right, a.left - b.right);
  const horizontalOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  if (horizontalOverlap > 0) return Math.max(b.top - a.bottom, a.top - b.bottom);
  return null;
}

/**
 * The gap of each area: the smallest non-null gap to its neighbours, or null when none is measured. `rects` is keyed by area name.
 */
export function areaGaps(rects) {
  return Object.fromEntries(AREAS.map(({ name }) => {
    const gaps = NEIGHBOURS[name]
      .map(other => gapBetween(rects[name] ?? null, rects[other] ?? null))
      .filter(gap => gap !== null);
    return [name, gaps.length > 0 ? Math.min(...gaps) : null];
  }));
}

function areaLine(name, reading) {
  if (reading === null || reading === undefined) {
    return { line: `READ ${name}: FAIL element not found`, failed: true };
  }
  const problems = [];
  const effectiveRadius = reading.clips ? reading.radius : 0;
  if (effectiveRadius < MIN_RADIUS_PX) {
    problems.push(reading.radius >= MIN_RADIUS_PX && !reading.clips
      ? `radius ${reading.radius}px does not clip the content (overflow is not hidden)`
      : `radius ${reading.radius}px is below ${MIN_RADIUS_PX}px`);
  }
  if (reading.gap !== null && reading.gap < MIN_GAP_PX) problems.push(`gap ${reading.gap}px is below ${MIN_GAP_PX}px`);
  if (problems.length > 0) return { line: `READ ${name}: FAIL ${problems.join('; ')}`, failed: true };
  if (reading.gap === null) return { line: `READ ${name}: ok (gap not measured: no visible neighbour)`, failed: false };
  return { line: `READ ${name}: ok`, failed: false };
}

export function panelsVerdict(readings) {
  const lines = [];
  let failed = false;
  for (const area of AREAS) {
    const result = areaLine(area.name, readings[area.name] ?? null);
    lines.push(result.line);
    if (result.failed) failed = true;
  }
  return { lines, failed };
}
