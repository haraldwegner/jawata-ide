// The jawata brand texts, the mark and its stylesheet. Plain data: no Theia import, no system-specific code.
const markSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">'
    + '<rect x="2" y="2" width="44" height="44" rx="10" ry="10" fill="#2b6cb0"/>'
    + '<text x="24" y="34" font-family="sans-serif" font-size="28" font-weight="bold" text-anchor="middle" fill="#ffffff">j</text>'
    + '</svg>';

export const BRAND = {
    name: 'jawata-ide',
    aboutLine: 'jawata-ide: Theia with jawata-chat and jawata-java built in',
    welcomeLine: 'Welcome to jawata-ide',
    markSvg,
    markClass: 'jawata-mark'
};

export const BRAND_CSS = [
    '.jawata-mark { display: inline-block; width: 48px; height: 48px; }',
    '.jawata-mark svg { width: 48px; height: 48px; }',
    '.gs-section:has(.codicon-question) { display: none; }'
].join('\n');
