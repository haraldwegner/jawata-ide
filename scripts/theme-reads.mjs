// Pure readers of the theme check (S9d): judge the body classes, the colour theme picker, the plugins Theia deployed, and the third-party
// notices page. Holds no file, network or window access; the driver (theme-check.mjs) feeds it what it read.
import { dirname, join } from 'node:path';
import { pluginsFailures } from './window-reads.mjs';

export const EXPECTED_THEME_ID = 'jawata-ultra';
export const PICKER_COMMAND_LABEL = 'Preferences: Color Theme';
export const NOTICES_COMMAND_LABEL = 'jawata-ide: Show Third-Party Notices';
export const NOTICES_NEEDLES = [
  'Copyright (c) 2023 Arby',
  'Permission is hereby granted, free of charge, to any person obtaining a copy',
  'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND',
];

// Answers the reasons the body does not carry the dark base theme and the expected theme id.
export function themeFailures(bodyClasses, themeId) {
  const reasons = [];
  for (const name of ['vs-dark', themeId]) {
    if (!bodyClasses.includes(name)) reasons.push(`body class ${name} is missing`);
  }
  return reasons;
}

// Answers the reasons the colour picker does not show the theme as the current row: the first row that names it must be focused.
export function pickerFailures(rows, themeId) {
  const row = rows.find((r) => r.text.includes(themeId));
  if (!row) return [`no picker row shows ${themeId}`];
  if (!row.classes.includes('focused')) return [`picker row ${themeId} is not the current (focused) row`];
  return [];
}

// Answers the keys of the manifests that contribute at least one theme.
export function themePlugins(manifestsById) {
  return Object.keys(manifestsById).filter((id) => {
    const themes = manifestsById[id]?.contributes?.themes;
    return Array.isArray(themes) && themes.length > 0;
  });
}

// Answers the reasons the deployed plugins do not match the expected ones, then one reason for each deployed plugin that contributes a theme.
export function extensionsFailures(deployed, expectedIds, pluginsRoot, manifestsById) {
  const themed = new Set(themePlugins(manifestsById));
  const reasons = pluginsFailures(deployed, expectedIds, pluginsRoot);
  for (const id of deployed.ids) {
    if (themed.has(id.toLowerCase())) reasons.push(`plugin ${id} contributes a theme`);
  }
  return reasons;
}

// Answers the reasons the notices command is not listed, or its opened text lacks one of the needles.
export function noticesFailures(paletteRows, openedText) {
  const reasons = [];
  const listed = paletteRows.some((row) => {
    const text = row.trim();
    return text === NOTICES_COMMAND_LABEL || text.split('\n')[0] === NOTICES_COMMAND_LABEL;
  });
  if (!listed) reasons.push(`palette does not list ${NOTICES_COMMAND_LABEL}`);
  for (const needle of NOTICES_NEEDLES) {
    if (!openedText.includes(needle)) reasons.push(`opened text lacks ${needle}`);
  }
  return reasons;
}

// Answers the path of the check picture: in the parent folder of the profile folder.
export function screenshotPath(profileFolder) {
  return join(dirname(profileFolder), '28l-ide-theme-check.png');
}

// Answers the four lines of the theme verdict (theme, picker, extensions, notices) and whether any reading failed.
export function themeVerdict(reading) {
  const readings = [
    ['theme', themeFailures(reading.theme.classes, EXPECTED_THEME_ID)],
    ['picker', pickerFailures(reading.picker.rows, EXPECTED_THEME_ID)],
    ['extensions', extensionsFailures(reading.extensions.deployed, reading.extensions.expectedIds, reading.extensions.pluginsRoot, reading.extensions.manifests)],
    ['notices', noticesFailures(reading.notices.rows, reading.notices.text)],
  ];
  const lines = readings.map(([name, reasons]) => (reasons.length === 0 ? `READ ${name}: ok` : `READ ${name}: FAIL ${reasons.join('; ')}`));
  return { lines, failed: readings.some(([, reasons]) => reasons.length > 0) };
}
