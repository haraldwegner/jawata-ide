/**
 * Startup of the java commands check: the parts of the java extension copied from the chat source, and the check that
 * every path the copy needs exists before anything is copied.
 */
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The parts of the java extension copied from the chat source, as [sourceName, targetName] pairs. The source names
 * are the real names in packages/vscode-java (README.md is capitalised there; the shipped plugin keeps readme.md).
 */
export const EXTENSION_PARTS = [
  ['package.json', 'package.json'],
  ['README.md', 'readme.md'],
  ['snippets', 'snippets'],
  ['dist', 'dist'],
  ['media', 'media'],
  ['resources', 'resources'],
];

/**
 * The paths the startup needs that do not exist: the plugins folder, the java extension folder under it, and every
 * source part of EXTENSION_PARTS in the chat source. Existence is checked by the exact names.
 *
 * @param {{ root: string, chatSource: string }} args the repository root and the chat source
 * @returns {string[]} the missing paths, in order; an empty array when all exist
 */
export function startupPathsMissing({ root, chatSource }) {
  const source = join(chatSource, 'packages', 'vscode-java');
  const needed = [
    join(root, 'plugins'),
    join(root, 'plugins', 'jawata-java', 'extension'),
    ...EXTENSION_PARTS.map(([sourceName]) => join(source, sourceName)),
  ];
  return needed.filter((path) => !existsSync(path));
}

/**
 * Copies the plugins folder into the copy and replaces the copy's java extension with the parts of the chat source,
 * each under its target name. The extension folder is replaced, not merged.
 *
 * @param {{ root: string, chatSource: string, pluginsCopy: string }} args the root, the chat source and the copy
 */
export function copyPlugins({ root, chatSource, pluginsCopy }) {
  rmSync(pluginsCopy, { recursive: true, force: true });
  cpSync(join(root, 'plugins'), pluginsCopy, { recursive: true });
  const target = join(pluginsCopy, 'jawata-java', 'extension');
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  const source = join(chatSource, 'packages', 'vscode-java');
  for (const [sourceName, targetName] of EXTENSION_PARTS) {
    cpSync(join(source, sourceName), join(target, targetName), { recursive: true });
  }
}
