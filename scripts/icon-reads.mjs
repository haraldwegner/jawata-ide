// S9 merge M2: the pure decision of the icon check. From the text of the built electron main, the icon path in its window options, whether
// the file exists and its first 8 bytes, it answers the failures (none when the icon is fine). No window, no build.
import path from 'node:path';

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/**
 * The failures of the window icon.
 * @param {{electronMainText: string, projectPath: string, fileExists: (p: string) => boolean, firstBytes: (p: string) => number[]}} input
 * the text of src-gen/backend/electron-main.js, the project folder, and the two file-system readers
 * @returns {string[]} one line per failure, empty when the icon is fine
 */
export function iconFailures({ electronMainText, projectPath, fileExists, firstBytes }) {
  const start = electronMainText.indexOf('const config = {');
  if (start < 0) {
    return ['config not found in src-gen/backend/electron-main.js'];
  }
  // the icon is read from inside the windowOptions object only, its keys with or without quotes (the built file quotes them)
  const windowOptions = /["']?windowOptions["']?\s*:\s*\{([^}]*)\}/.exec(electronMainText.slice(start));
  const match = windowOptions && /["']?icon["']?\s*:\s*["']([^"']+)["']/.exec(windowOptions[1]);
  if (!match) {
    return ['no icon in the window options of src-gen/backend/electron-main.js'];
  }
  const icon = path.isAbsolute(match[1]) ? match[1] : path.resolve(projectPath, match[1]);
  if (!fileExists(icon)) {
    return [`window icon ${icon} is missing`];
  }
  const bytes = firstBytes(icon);
  if (bytes.length < PNG_SIGNATURE.length || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) {
    return [`window icon ${icon} is not a PNG`];
  }
  return [];
}
