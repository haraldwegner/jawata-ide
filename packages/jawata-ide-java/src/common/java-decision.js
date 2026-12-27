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

// The Java keywords (the reserved words, the literals true, false and null, and the contextual words var, record, yield, sealed, permits).
const JAVA_KEYWORDS = ['abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const', 'continue', 'default',
  'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'goto', 'if', 'implements', 'import', 'instanceof', 'int',
  'interface', 'long', 'native', 'new', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp', 'super',
  'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'void', 'volatile', 'while', 'true', 'false', 'null', 'var',
  'record', 'yield', 'sealed', 'permits'];

/**
 * The Monaco Monarch rules that colour Java: the keyword list and a tokenizer whose root state holds the line comment, the block comment
 * (its own `comment` state), the string and char literals with their escapes, the numbers (hexadecimal, decimal, floating, with underscores
 * and L, f, d suffixes), the identifiers (keyword.java when listed, type.identifier.java when they start with an upper-case letter,
 * identifier.java otherwise), the delimiters, the operators and the whitespace. Token names follow the TextMate classes the jawata-ultra
 * theme colours. The object is plain data apart from its regular expressions; setMonarchTokensProvider takes it as it is.
 * The rule subset is the one javaTokenize interprets.
 */
export function javaMonarchRules() {
  return {
    defaultToken: '',
    keywords: [...JAVA_KEYWORDS],
    tokenizer: {
      root: [
        [/\/\*/, 'comment.java', '@comment'],
        [/\/\/.*$/, 'comment.java'],
        [/"(?:[^"\\]|\\.)*"/, 'string.java'],
        [/'(?:[^'\\]|\\.)'/, 'string.java'],
        [/0[xX][0-9a-fA-F_]+[LlFfDd]?/, 'number.java'],
        [/\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?[LlFfDd]?/, 'number.java'],
        [/[a-zA-Z_$][\w$]*/, { cases: { '@keywords': 'keyword.java', '[A-Z][\\w$]*': 'type.identifier.java', '@default': 'identifier.java' } }],
        [/[{}()[\]]/, 'delimiter.java'],
        [/[;,.]/, 'delimiter.java'],
        [/[=<>!~?:&|+\-*\/^%]+/, 'operator.java'],
        [/\s+/, 'white'],
      ],
      comment: [
        [/[^*]+/, 'comment.java'],
        [/\*\//, 'comment.java', '@pop'],
        [/\*/, 'comment.java'],
      ],
    },
  };
}

/**
 * Runs the Monarch rules on one line and answers its tokens and its end state. This interpreter exists for the plain test (Monaco runs the
 * same rules itself): it handles the rule subset of javaMonarchRules, a single token name or a `cases` map, and a `@name` push or `@pop`.
 * startState is the state the line starts in ('root' or 'comment'); the end state is the state the line ends in.
 *
 * @param {object} rules the object javaMonarchRules answers
 * @param {string} line one line of Java
 * @param {string} [startState='root'] the state the line starts in
 * @returns {{ tokens: { text: string, token: string }[], state: string }}
 */
export function javaTokenize(rules, line, startState = 'root') {
  const stack = startState === 'root' ? ['root'] : ['root', startState];
  const tokens = [];
  let pos = 0;
  while (pos < line.length) {
    const rulesHere = rules.tokenizer[stack[stack.length - 1]];
    let matched = false;
    for (const [pattern, action, next] of rulesHere) {
      const sticky = new RegExp(pattern.source, 'y');
      sticky.lastIndex = pos;
      const found = sticky.exec(line);
      if (found === null || found[0] === '') continue;
      const text = found[0];
      tokens.push({ text, token: typeof action === 'string' ? action : tokenByCases(action.cases, text, rules.keywords) });
      if (next === '@pop') {
        if (stack.length > 1) stack.pop();
      } else if (typeof next === 'string' && next.startsWith('@')) {
        stack.push(next.slice(1));
      }
      pos += text.length;
      matched = true;
      break;
    }
    if (!matched) {
      tokens.push({ text: line[pos], token: rules.defaultToken });
      pos += 1;
    }
  }
  return { tokens, state: stack[stack.length - 1] };
}

// The token of an identifier by the cases map: '@keywords' is the keyword list, a key is a regular expression the whole text must match.
function tokenByCases(cases, text, keywords) {
  for (const [key, token] of Object.entries(cases)) {
    if (key === '@keywords' && keywords.includes(text)) return token;
    if (key === '@default') return token;
    if (key !== '@keywords' && new RegExp(`^(?:${key})$`).test(text)) return token;
  }
  return '';
}
