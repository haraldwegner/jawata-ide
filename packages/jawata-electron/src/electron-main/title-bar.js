// The title bar decision of the jawata-ide electron main process. Plain ES module, no import.
// Theia 1.78.1 (node_modules/@theia/core/lib/electron-main/electron-main-application.js lines 201-222) gives a native title bar on macOS whatever the
// preference says: getTitleBarStyle returns 'native' when the macOS test holds (line 205), and setTitleBarStyle sets useNativeWindowFrame to the macOS test or style === 'native'.
// jawata-ide draws its own title bar and menu on all three systems, so both answers below ignore the platform. The platform argument is accepted so
// that a test can show the answer does not depend on it; the production code never reads the system itself.

/** The title bar style of every window: always 'custom', whatever the platform (the argument is not read). */
export function titleBarStyleFor(platform) {
  return 'custom';
}

/** Whether the window uses the native frame: only when the style asks for it, on every platform (Theia's own macOS test is left out on purpose). */
export function usesNativeFrame(style, platform) {
  return style === 'native';
}
