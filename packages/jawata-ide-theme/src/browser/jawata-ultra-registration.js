// Registers jawata-ultra with Theia's theming service. The theme texts come as strings (jawata-ultra-data.js), so they are parsed here
// with comments allowed, and colour entries whose value is not a string are removed, as Theia's own clean step does.
import { parse } from 'jsonc-parser';

function parseTheme(text) {
  const json = parse(text, undefined, { disallowComments: false });
  if (json.colors) {
    for (const [key, value] of Object.entries(json.colors)) {
      if (typeof value !== 'string') { delete json.colors[key]; }
    }
  }
  return json;
}

/** Registers the theme of the four theme texts on the service and answers what the service answers. */
export function registerJawataUltra(service, data) {
  const json = parseTheme(data.main);
  const includes = {
    './dark_modern.json': parseTheme(data.dark_modern),
    './dark_plus.json': parseTheme(data.dark_plus),
    './dark_vs.json': parseTheme(data.dark_vs),
  };
  const editorBackground = json.colors?.['editor.background'] ?? includes['./dark_modern.json'].colors?.['editor.background'];
  if (editorBackground !== undefined) {
    json.colors = json.colors ?? {};
    json.colors['terminal.background'] ??= editorBackground;
  }
  return service.registerParsedTheme({
    id: 'jawata-ultra',
    label: 'jawata-ultra',
    description: '',
    uiTheme: 'vs-dark',
    json,
    includes,
  });
}
