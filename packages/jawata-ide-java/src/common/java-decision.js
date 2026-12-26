// Pure decisions of jawata-ide-java: which plugin ids are blocked, the Open VSX router config that keeps the rivals out of
// the gallery, and the Monaco language definitions for the language ids the Java plugin activates on.

/** The lower-case `<publisher>.<name>` id of a plugin metadata model. */
export function pluginIdOf(model) {
  return `${model.publisher}.${model.name}`.toLowerCase();
}

/** True when the plugin id, lower-cased, equals one of the rival ids, lower-cased. */
export function isBlocked(pluginId, rivals) {
  const id = pluginId.toLowerCase();
  return rivals.some((rival) => rival.toLowerCase() === id);
}

// Escapes the characters a regular expression reads as syntax, so that an id matches only itself.
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The Open VSX router config. `base` is `{config, registryApiUri}`: the config the command line gave (or undefined) and the
 * registry API address. Without a config the router uses the open-vsx registry alone; with one, its rules stay after ours.
 * Each rival gets one rule that matches its id exactly and sends it nowhere (`use: null`).
 */
export function routerConfigFor(rivals, base) {
  const ours = rivals.map((id) => ({ ifExtensionIdMatches: `^${escapeRegex(id)}$`, use: null }));
  if (base.config === undefined) {
    return { registries: { 'open-vsx': base.registryApiUri }, use: ['open-vsx'], rules: ours };
  }
  return { ...base.config, rules: [...ours, ...(base.config.rules ?? [])] };
}

// The languages this package knows how to register with Monaco, keyed by language id.
const LANGUAGES = {
  java: { id: 'java', extensions: ['.java'], aliases: ['Java', 'java'] },
};

/** The definitions of the ids this package knows, in the order given; an unknown id is skipped. */
export function languageDefinitions(ids) {
  return ids.filter((id) => Object.hasOwn(LANGUAGES, id)).map((id) => LANGUAGES[id]);
}
