// Pure readers of the AI window check: judge that the window shows no Theia AI chat view, no Theia AI settings, no Theia agent in a menu or
// the palette, and that the only chat is jawata's own. Holds no file, network or window access; the driver (ai-check.mjs) feeds them what it read.
import { FORBIDDEN_PALETTE_LABELS } from './window-reads.mjs';

// The names the chat's own manifest contributes, as Theia labels them: each command title, each view container title, each view name,
// the focus command of each view and the toggle command of each container. Theia makes the focus label `<container title>: Focus on <view> View`
// only for a view of a container the manifest declares (a plugin container); a view of a built-in container gets the plain `Focus on <view> View`.
// A manifest without the parts gives an empty list.
export function ownNamesFromManifest(manifest) {
  const contributes = manifest?.contributes ?? {};
  const names = [];
  for (const command of contributes.commands ?? []) {
    if (typeof command?.title === 'string') names.push(command.title);
  }
  const containerTitles = new Map();
  for (const list of Object.values(contributes.viewsContainers ?? {})) {
    for (const container of list ?? []) {
      if (typeof container?.id !== 'string' || typeof container?.title !== 'string') continue;
      containerTitles.set(container.id, container.title);
      names.push(container.title, `View: Toggle ${container.title}`);
    }
  }
  for (const [containerId, views] of Object.entries(contributes.views ?? {})) {
    for (const view of views ?? []) {
      if (typeof view?.name !== 'string') continue;
      names.push(view.name);
      const focus = `Focus on ${view.name} View`;
      names.push(containerTitles.has(containerId) ? `${containerTitles.get(containerId)}: ${focus}` : focus);
    }
  }
  return names;
}

// A name is forbidden when it says AI or agent and does not name jawata, and is not one of the chat's own names (a whole-name match).
function forbiddenName(name, ownNames) {
  if (ownNames.includes(name)) return false;
  const says = /\bAI\b/.test(name) || /\bagents?\b/i.test(name);
  return says && !/jawata/i.test(name);
}

// The view menu entries and the side bar parts: no view may be an AI or agent view.
export function aiViewReading({ viewMenuEntries, sideBarParts, ownNames = [] }) {
  const names = [...viewMenuEntries, ...sideBarParts];
  const bad = names.find((name) => forbiddenName(name, ownNames));
  return bad === undefined ? 'READ ai-view: ok' : `READ ai-view: FAIL forbidden view "${bad}"`;
}

// The rows a Settings-editor search for `agent` and for `ai` returned. Theia's AI preferences have ids that start with `ai-features`
// (from memory of Theia's source, not confirmed in this repository): such a row fails, as does a row whose label is forbidden.
export function aiSettingsReading({ rowsForAgent, rowsForAi, ownNames = [] }) {
  const rows = [...rowsForAgent, ...rowsForAi];
  const bad = rows.find((row) => row.id.startsWith('ai-features') || forbiddenName(row.label, ownNames));
  return bad === undefined ? 'READ ai-settings: ok' : `READ ai-settings: FAIL setting "${bad.id}" "${bad.label}"`;
}

// Every menu of the menu bar: a forbidden entry fails, naming its menu and the entry.
export function aiMenusReading({ menus, ownNames = [] }) {
  for (const { menu, entries } of menus) {
    const bad = entries.find((entry) => forbiddenName(entry, ownNames));
    if (bad !== undefined) return `READ ai-menus: FAIL menu "${menu}" entry "${bad}"`;
  }
  return 'READ ai-menus: ok';
}

// The results of the queries AI and agent: a forbidden label fails, as does one of FORBIDDEN_PALETTE_LABELS. The control is a query for
// a command that exists; an empty control means the palette could not be read, so it fails rather than passes.
export function aiPaletteReading({ queryAi, queryAgent, control, ownNames = [] }) {
  if (control.length === 0) return 'READ ai-palette: FAIL the control query answered nothing, so the palette was not read';
  const results = [...queryAi, ...queryAgent];
  const bad = results.find((label) => forbiddenName(label, ownNames) || FORBIDDEN_PALETTE_LABELS.includes(label));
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
