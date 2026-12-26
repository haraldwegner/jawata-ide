// The window options of the electron main, with a relative window icon resolved against the application's project path. Pure: it
// imports no electron and no Theia module, so the tests run it on plain objects.
import path from 'node:path';

/**
 * Resolves a relative string icon of the window options against the project path. Every other option is kept; an icon that is absent,
 * not a string, or already absolute is left as it is. The options given are not mutated: the answer is a new object when the icon is
 * resolved.
 * @param {object} options the window options as the electron main built them
 * @param {string} projectPath the application's project path, the folder a relative icon is found in
 * @returns {object} the window options with the icon resolved
 */
export function withAbsoluteIcon(options, projectPath) {
  if (typeof options.icon !== 'string' || path.isAbsolute(options.icon)) {
    return options;
  }
  return { ...options, icon: path.resolve(projectPath, options.icon) };
}
