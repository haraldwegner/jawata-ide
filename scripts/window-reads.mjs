// Pure readers of the window check (A3): judge the plugins Theia deployed (from its deploy log), the window title and the command palette.
// Holds no file, network or window access; the driver (window-check.mjs) feeds it what it read.

// The palette labels that must not appear in the window (the forbidden AI entries).
export const FORBIDDEN_PALETTE_LABELS = ['AI: Add local MCP config...', 'Show AI Settings'];

// Answers the plugin ids, the plugin paths and the batch counts Theia wrote in its deploy log (the backend runs with --log-level=debug).
export function deployedPlugins(logText) {
  const ids = [];
  const paths = [];
  const batches = [];
  for (const line of logText.split('\n')) {
    const id = /will deploy plugin (\S+)/.exec(line);
    if (id && !ids.includes(id[1])) ids.push(id[1]);
    const batch = /Deploy batch of (\d+) accepted plugins/.exec(line);
    if (batch) batches.push(Number(batch[1]));
  }
  // Theia prints the paths as one bracketed array that may run over several lines, so the array is read from the whole text.
  for (const array of logText.matchAll(/local path to deploy on remote instance\s*\[([^\]]*)\]/g)) {
    for (const match of array[1].matchAll(/\/[^\s'",\]]+/g)) paths.push(match[0]);
  }
  return { ids, paths, batches };
}

// Answers the ids the manifests give in the form of Theia's `will deploy plugin` line: the manifest name in lower case
// (the local directory resolver names a plugin after its folder, which carries the manifest name; the line has no publisher).
export function expectedPluginIds(manifests) {
  return manifests.map((m) => String(m.name).toLowerCase());
}

// Answers up to `limit` lines (default 10) of the log that hold `will deploy plugin` or `Deploy batch`, word for word and in log order,
// so a failed reading shows the real text (the app log is deleted with the run's profile folder).
export function deployLogLines(logText, limit = 10) {
  return logText.split('\n').filter((line) => line.includes('will deploy plugin') || line.includes('Deploy batch')).slice(0, limit);
}

// Answers the reasons the deployed plugins do not match the expected ones: an extra or missing id, a path outside the plugins root,
// and a batch count that is missing or differs from the number of expected plugins.
export function pluginsFailures(deployed, expectedIds, pluginsRoot) {
  const reasons = [];
  const want = new Set(expectedIds.map((id) => id.toLowerCase()));
  const got = new Set(deployed.ids.map((id) => id.toLowerCase()));
  for (const id of deployed.ids) {
    if (!want.has(id.toLowerCase())) reasons.push(`extra plugin ${id} was deployed`);
  }
  for (const id of expectedIds) {
    if (!got.has(id.toLowerCase())) reasons.push(`plugin ${id} was not deployed`);
  }
  for (const path of deployed.paths) {
    if (path !== pluginsRoot && !path.startsWith(`${pluginsRoot}/`)) reasons.push(`plugin path ${path} is outside ${pluginsRoot}`);
  }
  if (deployed.batches.length === 0) reasons.push('no deploy batch count was logged');
  for (const n of deployed.batches) {
    if (n !== expectedIds.length) reasons.push(`deploy batch of ${n} plugins, expected ${expectedIds.length}`);
  }
  return reasons;
}

// Answers whether the window title contains the name (case-sensitive).
export function titleShowsName(title, name) {
  return title.includes(name);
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

  const plugin = pluginsFailures(reading.plugins.deployed, reading.plugins.expectedIds, reading.plugins.pluginsRoot);
  if (plugin.length === 0) {
    lines.push('READ plugins: ok');
  } else {
    failed = true;
    lines.push(`READ plugins: FAIL ${plugin.join('; ')}`);
  }

  if (titleShowsName(reading.title.text, reading.title.name)) {
    lines.push('READ title: ok');
  } else {
    failed = true;
    lines.push(`READ title: FAIL ${reading.title.name} is not in the window title ${reading.title.text}`);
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
