// The pure readers of the Maven window check (the window row java-maven): they take the texts a window shows and answer the READ lines.
// No file is read here, no process is started and no page is opened.

/**
 * The names of the two Explorer views a Maven folder opens with: the Java Projects view and the Maven view.
 * From packages/vscode-java/package.json lines 154-161 (`contributes.views.explorer`: `name` "Java Projects" and "Maven").
 */
export const MAVEN_VIEW_NAMES = ['Java Projects', 'Maven'];

/**
 * The title of the command that creates a Java project, as the palette search finds it: `jawata Java: Create Java Project`
 * (packages/vscode-java/package.json line 76); the search text is the part after the colon.
 */
export const CREATE_PROJECT_TITLE = 'Create Java Project';

/**
 * The two offers of the welcome page: the walkthrough step that opens a Java project folder and the step that creates one
 * (packages/vscode-java/package.json lines 38 and 52, `contributes.walkthroughs` with the id jawataJava.start).
 */
export const WALKTHROUGH_STEP_TITLES = ['Open a Java project folder', 'Create a Java project'];

/** The file the create command writes at the root of the new folder (packages/vscode-java/src/createProject.ts line 53). */
export const CREATE_PROJECT_FILE = 'pom.xml';

/** The text cut to 160 characters, for a FAIL line that shows what the window read. */
function shown(text) {
  return text.slice(0, 160);
}

/**
 * The READ line of the Maven folder's views: ok when the view parts hold every name of MAVEN_VIEW_NAMES; else FAIL naming
 * the missing names and the parts read.
 *
 * @param {{ parts: string[] }} input the trimmed header texts of the page's view parts
 * @returns {string}
 */
export function mavenViewsReading({ parts }) {
  const missing = MAVEN_VIEW_NAMES.filter((name) => !parts.includes(name));
  if (missing.length > 0) {
    return `READ java-maven-views: FAIL the parts lack ${missing.join(', ')}, they are ${parts.join(' | ')}`;
  }
  return 'READ java-maven-views: ok';
}

/**
 * The READ line of the create command: ok when the new folder holds CREATE_PROJECT_FILE and the project's name is shown
 * in a view part or a tab label; else FAIL naming what is missing.
 *
 * @param {{ folderFiles: string[], tabLabels: string[], parts: string[], projectName: string }} input
 * @returns {string}
 */
export function createProjectReading({ folderFiles, tabLabels, parts, projectName }) {
  const missing = [];
  if (!folderFiles.includes(CREATE_PROJECT_FILE)) {
    missing.push(`the folder lacks ${CREATE_PROJECT_FILE}`);
  }
  if (![...parts, ...tabLabels].some((text) => text.includes(projectName))) {
    missing.push(`the project ${projectName} is not shown in the views`);
  }
  if (missing.length > 0) {
    return `READ java-create-project: FAIL ${missing.join('; ')}`;
  }
  return 'READ java-create-project: ok';
}

/**
 * The READ line of the welcome page: ok when its text holds every offer of WALKTHROUGH_STEP_TITLES; else FAIL naming the
 * offers missing and the text cut to 160 characters.
 *
 * @param {{ welcomeText: string }} input
 * @returns {string}
 */
export function welcomeOffersReading({ welcomeText }) {
  const missing = WALKTHROUGH_STEP_TITLES.filter((title) => !welcomeText.includes(title));
  if (missing.length > 0) {
    return `READ java-welcome-offers: FAIL the welcome page lacks ${missing.join(', ')}, it reads ${shown(welcomeText)}`;
  }
  return 'READ java-welcome-offers: ok';
}

/**
 * The READ line of the removed run (jawata-java left out of the plugins): ok when no Maven view name is among the parts,
 * no welcome offer is in the welcome text, and the palette search found no command; else FAIL naming what still shows.
 *
 * @param {{ parts: string[], welcomeText: string, commandMatches: string[] }} input
 * @returns {string}
 */
export function removedNoneReading({ parts, welcomeText, commandMatches }) {
  const still = [
    ...MAVEN_VIEW_NAMES.filter((name) => parts.includes(name)),
    ...WALKTHROUGH_STEP_TITLES.filter((title) => welcomeText.includes(title)),
    ...commandMatches.map((title) => `the palette command ${title}`),
  ];
  if (still.length > 0) {
    return `READ java-removed-none: FAIL still shows ${still.join(', ')}`;
  }
  return 'READ java-removed-none: ok';
}
