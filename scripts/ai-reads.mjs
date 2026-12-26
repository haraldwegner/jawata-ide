// Pure readers of the AI window check: judge that the window shows no Theia AI chat view, no Theia AI settings, no Theia agent in a menu or
// the palette, and that the only chat is jawata's own. Holds no file, network or window access; the driver (ai-check.mjs) feeds them what it read.
import { FORBIDDEN_PALETTE_LABELS } from './window-reads.mjs';

// jawata's own view and command names that say agent without the word jawata: the two views, the menu entry and the focus command
// the window generates for one of them. The focus command has the form `<container>: Focus on <view> View` (the container any text
// without a colon) or the plain form `Focus on <view> View`, which is accepted only for a view of OWN_VIEWS. Whole-name match only.
const OWN_NAMES = ['Agents and languages', 'Agents and languages…', 'Agent Control'];
const OWN_VIEWS = ['Agents and languages', 'Agent Control', 'Chat'];
function ownName(name) {
  if (OWN_NAMES.includes(name)) return true;
  const focus = /^(?:[^:]+: )?Focus on (.+) View$/.exec(name);
  return focus !== null && OWN_VIEWS.includes(focus[1]);
}

// A name is forbidden when it says AI or agent and does not name jawata, and is not one of jawata's own names (a jawata name is allowed).
function forbiddenName(name) {
  if (ownName(name)) return false;
  const says = /\bAI\b/.test(name) || /\bagents?\b/i.test(name);
  return says && !/jawata/i.test(name);
}

// The view menu entries and the side bar parts: no view may be an AI or agent view.
export function aiViewReading({ viewMenuEntries, sideBarParts }) {
  const names = [...viewMenuEntries, ...sideBarParts];
  const bad = names.find(forbiddenName);
  return bad === undefined ? 'READ ai-view: ok' : `READ ai-view: FAIL forbidden view "${bad}"`;
}

// The rows a Settings-editor search for `agent` and for `ai` returned. Theia's AI preferences have ids that start with `ai-features`
// (from memory of Theia's source, not confirmed in this repository): such a row fails, as does a row whose label is forbidden.
export function aiSettingsReading({ rowsForAgent, rowsForAi }) {
  const rows = [...rowsForAgent, ...rowsForAi];
  const bad = rows.find((row) => row.id.startsWith('ai-features') || forbiddenName(row.label));
  return bad === undefined ? 'READ ai-settings: ok' : `READ ai-settings: FAIL setting "${bad.id}" "${bad.label}"`;
}

// Every menu of the menu bar: a forbidden entry fails, naming its menu and the entry.
export function aiMenusReading({ menus }) {
  for (const { menu, entries } of menus) {
    const bad = entries.find(forbiddenName);
    if (bad !== undefined) return `READ ai-menus: FAIL menu "${menu}" entry "${bad}"`;
  }
  return 'READ ai-menus: ok';
}

// The results of the queries AI and agent: a forbidden label fails, as does one of FORBIDDEN_PALETTE_LABELS. The control is a query for
// a command that exists; an empty control means the palette could not be read, so it fails rather than passes.
export function aiPaletteReading({ queryAi, queryAgent, control }) {
  if (control.length === 0) return 'READ ai-palette: FAIL the control query answered nothing, so the palette was not read';
  const results = [...queryAi, ...queryAgent];
  const bad = results.find((label) => forbiddenName(label) || FORBIDDEN_PALETTE_LABELS.includes(label));
  return bad === undefined ? 'READ ai-palette: ok' : `READ ai-palette: FAIL forbidden command "${bad}"`;
}

// The side-bar tab titles of the window and the text of the chat view's frames. The chat is a webview, so its text comes from the frames,
// not from a part element: a jawata chat tab must exist, and its frame text must not be blank.
export function chatReading({ tabTitles, frameText }) {
  const hasChat = tabTitles.some((title) => /jawata\s*chat/i.test(title));
  if (!hasChat) return `READ ai-chat-jawata: FAIL no jawata chat tab in the window, the tabs are ${JSON.stringify(tabTitles)}`;
  if (frameText.trim().length === 0) return 'READ ai-chat-jawata: FAIL the jawata chat frame text is empty';
  return 'READ ai-chat-jawata: ok';
}
