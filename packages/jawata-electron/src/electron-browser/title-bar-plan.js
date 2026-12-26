// The decision of Theia's ElectronMenuContribution.setMenu (node_modules/@theia/core/lib/electron-browser/menu/electron-menu-contribution.js, lines 191-200):
// the custom title bar is made when there is no menu bar yet, and the native menu is set; here the macOS exception of Theia is kept only where
// the platform is darwin, and the platform value only ever arrives as an argument (the browser's navigator text is read once by the module).
// Plain ES module, no import.

/** The platform value for the browser's navigator.platform text: darwin for Mac..., win32 for Win..., otherwise linux. */
export function platformOf(navigatorPlatform) {
  const text = navigatorPlatform ?? '';
  if (text.startsWith('Mac')) return 'darwin';
  if (text.startsWith('Win')) return 'win32';
  return 'linux';
}

/** What the window shows: a custom title bar when the style is custom and there is no menu bar yet; the native menu otherwise, and on darwin always. */
export function titleBarPlan({ style, platform, hasMenuBar }) {
  const customTitleBar = style === 'custom' && !hasMenuBar;
  const nativeMenu = !customTitleBar || platform === 'darwin';
  return { customTitleBar, nativeMenu };
}
