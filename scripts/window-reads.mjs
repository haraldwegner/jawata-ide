// Pure readers of the window check (A3): judge what the extension list, About and the command palette show.
// Holds no file, network or window access; the driver (window-check.mjs) feeds it what it read.

// The palette labels that must not appear in the window (the forbidden AI entries).
export const FORBIDDEN_PALETTE_LABELS = ['AI: Add local MCP config...', 'Show AI Settings'];

// Answers the names the Extensions view must show: each manifest's displayName, or its name when there is none.
export function expectedExtensionNames(manifests) {
  return manifests.map((m) => m.displayName || m.name);
}

// Answers which expected names are not equal to any shown line (trimmed, case-insensitive).
export function missingNames(shownLines, expected) {
  const shown = new Set(shownLines.map((l) => l.trim().toLowerCase()));
  return expected.filter((name) => !shown.has(name.trim().toLowerCase()));
}

// Answers whether the first non-empty line of the About dialog text is the given name.
export function aboutShowsName(dialogText, name) {
  const first = dialogText.split('\n').map((l) => l.trim()).find((l) => l.length > 0);
  return first === name;
}

// Answers the first command title of a manifest; throws when the manifest has no command.
export function controlTitle(manifest) {
  const commands = manifest?.contributes?.commands;
  if (!Array.isArray(commands) || commands.length === 0) {
    throw new Error('manifest has no command to take the control title from');
  }
  return commands[0].title;
}

// Answers which of the given labels equal some palette row (trimmed, case-sensitive).
export function presentLabels(rows, labels) {
  const shown = new Set(rows.map((r) => r.trim()));
  return labels.filter((label) => shown.has(label.trim()));
}

// Answers the lines of the window verdict and whether any reading failed.
export function verdict(reading) {
  const lines = [];
  let failed = false;

  const missing = missingNames(reading.extensions.shown, reading.extensions.expected);
  if (missing.length === 0) {
    lines.push('READ extensions: ok');
  } else {
    failed = true;
    lines.push(`READ extensions: FAIL missing ${missing.join(', ')}`);
  }

  if (aboutShowsName(reading.about.text, reading.about.name)) {
    lines.push('READ about: ok');
  } else {
    failed = true;
    lines.push(`READ about: FAIL ${reading.about.name} is not the first line of the About dialog`);
  }

  const reasons = [];
  const control = reading.palette.control;
  if (presentLabels(control.rows, [control.title]).length === 0) {
    reasons.push(`control "${control.title}" not shown`);
  }
  for (const entry of reading.palette.forbidden) {
    if (presentLabels(entry.rows, [entry.label]).length > 0) {
      reasons.push(`forbidden ${entry.label} shown`);
    }
  }
  if (reasons.length === 0) {
    lines.push('READ palette: ok');
  } else {
    failed = true;
    lines.push(`READ palette: FAIL ${reasons.join('; ')}`);
  }

  return { lines, failed };
}

// Answers the status line of a failed app start and the last 40 lines of its log, each prefixed with "app: ".
export function appFailureBlock(exitCode, signal, logText) {
  let status = 'app status: still running';
  if (exitCode !== null) status = `app status: exit code ${exitCode}`;
  else if (signal !== null) status = `app status: signal ${signal}`;
  const text = logText.endsWith('\n') ? logText.slice(0, -1) : logText;
  const lines = text === '' ? [] : text.split('\n');
  return [status, ...lines.slice(-40).map((line) => `app: ${line}`)];
}

// Answers the index of the first page whose url starts with file:// or http://127.0.0.1:, or -1 when none does.
export function pageChoice(urls) {
  return urls.findIndex((url) => url.startsWith('file://') || url.startsWith('http://127.0.0.1:'));
}

// Answers the header of a missing shell, every page as "page: <url> | <title>", and when there are console lines the last 20 of them, prefixed "console: ".
export function shellFailureBlock(pages, consoleLines) {
  const block = ['window check: shell not found; pages:', ...pages.map((p) => `page: ${p.url} | ${p.title}`)];
  if (consoleLines.length > 0) {
    block.push('window check: last page messages:', ...consoleLines.slice(-20).map((line) => `console: ${line}`));
  }
  return block;
}

// Answers the count line "<prefix> count: <n>" and then the first max entries of the list, each as "<prefix>: <entry>".
export function readingBlock(prefix, lines, max) {
  return [`${prefix} count: ${lines.length}`, ...lines.slice(0, max).map((line) => `${prefix}: ${line}`)];
}

// Answers the arguments Electron is started with: the application folder first, then what `theia start` passes
// (application-package-manager.js startElectron: [appPath, ...args], with --plugins=local-dir:plugins), then the three the window check needs.
export function electronLaunchArguments(root, debugPort, profile) {
  return [root, '--plugins=local-dir:plugins', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, '--no-sandbox'];
}
