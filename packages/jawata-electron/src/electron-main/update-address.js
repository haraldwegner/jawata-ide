/**
 * The one address the product reads its published version file from. It is the only place of
 * the repository that holds this address. The address may be overridden by JAWATA_UPDATE_ADDRESS, read once at start.
 */
export const UPDATE_ADDRESS = 'https://jawata.org/version.json';

/**
 * Gives the address the version file is read from: the JAWATA_UPDATE_ADDRESS variable of the given
 * environment when it is a non-empty text, otherwise UPDATE_ADDRESS.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {string}
 */
export function updateAddress(env) {
  const override = env.JAWATA_UPDATE_ADDRESS;
  return typeof override === 'string' && override !== '' ? override : UPDATE_ADDRESS;
}
