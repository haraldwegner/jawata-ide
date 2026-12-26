// Pure judgement of the panels reading: the corner radius and the inset (margin) of the four areas.
// A reading is { radius, inset } in pixels, or null when the element was not found.
import { AREAS } from '../packages/jawata-panels/src/browser/panels-style.js';

export const MIN_RADIUS_PX = 6;
export const MIN_INSET_PX = 2;

function areaLine(name, reading) {
  if (reading === null || reading === undefined) {
    return { line: `READ ${name}: FAIL element not found`, failed: true };
  }
  const problems = [];
  if (reading.radius < MIN_RADIUS_PX) problems.push(`radius ${reading.radius}px is below ${MIN_RADIUS_PX}px`);
  if (reading.inset < MIN_INSET_PX) problems.push(`inset ${reading.inset}px is below ${MIN_INSET_PX}px`);
  if (problems.length === 0) return { line: `READ ${name}: ok`, failed: false };
  return { line: `READ ${name}: FAIL ${problems.join('; ')}`, failed: true };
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
