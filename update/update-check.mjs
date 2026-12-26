/**
 * Splits a dotted version text such as 4.10.0 into its integer parts. Returns null
 * when the text is not a dotted number (digits separated by single dots).
 *
 * @param {unknown} text
 * @returns {number[] | null}
 */
function dottedParts(text) {
  if (typeof text !== 'string' || !/^\d+(\.\d+)*$/.test(text)) {
    return null;
  }
  return text.split('.').map((part) => Number(part));
}

/**
 * Compares two dotted number lists part by part as integers, padding the shorter with zeros.
 * Returns a positive number when a is higher, negative when lower, zero when equal.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number}
 */
function compareParts(a, b) {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) {
      return x - y;
    }
  }
  return 0;
}

/**
 * Reads the engine's published version file through the injected reader and says whether
 * the IDE offered in it is higher than the installed version, with the file's url, sha256
 * and source tag for this platform. The module holds no default address and no default
 * version: everything comes from the file and from the caller.
 *
 * A sha256 must be exactly 64 hexadecimal characters. Every case that is not an offer
 * returns available false, the fields it cannot fill as null, and a message that says why.
 *
 * @param {{ installedVersion: string, platform: string, versionFile: string, read: (path: string) => string | Promise<string> }} options
 * @returns {Promise<{ available: boolean, version: string | null, url: string | null, sha256: string | null, sourceTag: string | null, message: string }>}
 */
export async function checkUpdate({ installedVersion, platform, versionFile, read }) {
  const notAvailable = (message) => ({
    available: false,
    version: null,
    url: null,
    sha256: null,
    sourceTag: null,
    message,
  });

  let data;
  try {
    data = JSON.parse(await read(versionFile));
  } catch {
    return notAvailable(`The version file ${versionFile} could not be read or is not JSON.`);
  }

  const ide = data && typeof data === 'object' ? data.ide : undefined;
  if (!ide || typeof ide !== 'object') {
    return notAvailable(`The version file ${versionFile} has no ide key.`);
  }

  const offered = dottedParts(ide.version);
  if (offered === null) {
    return notAvailable('The ide.version in the version file is not a dotted number.');
  }

  const installed = dottedParts(installedVersion);
  if (installed === null) {
    return notAvailable(`The installed version ${installedVersion} is not a dotted number.`);
  }

  if (compareParts(offered, installed) <= 0) {
    return notAvailable(`No newer ide version is published: ${ide.version} is not higher than ${installedVersion}.`);
  }

  const entry = ide.files && typeof ide.files === 'object' ? ide.files[platform] : undefined;
  if (!entry || typeof entry !== 'object' || typeof entry.url !== 'string') {
    return notAvailable(`The version file has no ide file for the platform ${platform}.`);
  }

  if (typeof entry.sha256 !== 'string' || !/^[0-9a-fA-F]{64}$/.test(entry.sha256)) {
    return notAvailable(`The sha256 for the platform ${platform} is not 64 hexadecimal characters.`);
  }

  return {
    available: true,
    version: ide.version,
    url: entry.url,
    sha256: entry.sha256,
    sourceTag: typeof ide.sourceTag === 'string' ? ide.sourceTag : null,
    message: `Version ${ide.version} is available.`,
  };
}

/**
 * Maps a Node process platform and architecture pair to the key the version file uses for
 * its IDE files: linux-x64, macos-arm64, macos-x64 or windows-x64. Any other pair gives null.
 *
 * @param {{ platform: string, arch: string }} options
 * @returns {'linux-x64' | 'macos-arm64' | 'macos-x64' | 'windows-x64' | null}
 */
export function platformKeyOf({ platform, arch }) {
  const keys = {
    'linux-x64': 'linux-x64',
    'darwin-arm64': 'macos-arm64',
    'darwin-x64': 'macos-x64',
    'win32-x64': 'windows-x64',
  };
  return keys[`${platform}-${arch}`] ?? null;
}

/**
 * Gives the version-file key for this machine, from process.platform and process.arch.
 *
 * @returns {'linux-x64' | 'macos-arm64' | 'macos-x64' | 'windows-x64' | null}
 */
export function machinePlatformKey() {
  return platformKeyOf({ platform: process.platform, arch: process.arch });
}
