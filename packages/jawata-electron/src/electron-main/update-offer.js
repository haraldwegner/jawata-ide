import { checkUpdate } from '../../../../update/update-check.mjs';

/**
 * Checks once for a newer IDE version through checkUpdate and, only when one is available,
 * calls notify with the result. It holds no address; the caller passes the version file and
 * the reader. It never throws: a failing reader or notifier gives a returned result, and the
 * failing check gives available false.
 *
 * @param {{ installedVersion: string, platform: string, versionFile: string, read: (path: string) => string | Promise<string>, notify: (result: object) => void }} options
 * @returns {Promise<{ available: boolean, version: string | null, url: string | null, sha256: string | null, sourceTag: string | null, message: string }>}
 */
export async function offerUpdate({ installedVersion, platform, versionFile, read, notify }) {
  let result;
  try {
    result = await checkUpdate({ installedVersion, platform, versionFile, read });
  } catch (error) {
    return {
      available: false,
      version: null,
      url: null,
      sha256: null,
      sourceTag: null,
      message: `The update check failed: ${error?.message ?? 'unknown error'}.`,
    };
  }
  if (result.available) {
    try {
      await notify(result);
    } catch {
      // A notifier that fails must not stop startup; the result is still returned.
    }
  }
  return result;
}
