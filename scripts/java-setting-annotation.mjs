// Reading of the setting jawata.annotation.processing in the Java command window check.
//
// GUESSES (not verified in a window run; no window was run for this file):
//  - the fixture is imported as a plain Eclipse-style folder (a .project and a .classpath) through the app's Open pop-up;
//  - `jawata Java: Import Java Projects into Workspace` and `jawata Java: Compile Workspace` need no argument;
//  - the Problems view is opened with the palette entry `View: Toggle Problems`;
//  - the Problems text is read from the DOM node matched by the selector `.theia-problems-container` (a guess at the panel class);
//  - quick open takes the file name `Hello.java` and Enter opens it, as the snippets check does;
//  - the processor is compiled and packed by the javac and jar next to the java program (the same tools makeExtraJars uses).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const READ = 'READ java-setting-annotation-processing:';
const SETTING_KEY = 'jawata.annotation.processing';
const PROBLEM_NAME = 'GeneratedHello';
const PROJECT_NAME = 'apt-proj';

const PROJECT_FILE = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<projectDescription>\n'
  + `  <name>${PROJECT_NAME}</name>\n`
  + '  <buildSpec>\n'
  + '    <buildCommand><name>org.eclipse.jdt.core.javabuilder</name><arguments></arguments></buildCommand>\n'
  + '  </buildSpec>\n'
  + '  <natures>\n'
  + '    <nature>org.eclipse.jdt.core.javanature</nature>\n'
  + '  </natures>\n'
  + '</projectDescription>\n';

const HELLO_SOURCE = 'public class Hello {\n'
  + '    GeneratedHello generated = new GeneratedHello();\n'
  + '}\n';

const PROCESSOR_SOURCE = 'package gen;\n'
  + 'import java.io.Writer;\n'
  + 'import java.util.Set;\n'
  + 'import javax.annotation.processing.*;\n'
  + 'import javax.lang.model.SourceVersion;\n'
  + 'import javax.lang.model.element.TypeElement;\n'
  + '@SupportedAnnotationTypes("*")\n'
  + 'public class GenProcessor extends AbstractProcessor {\n'
  + '  private boolean done;\n'
  + '  @Override public SourceVersion getSupportedSourceVersion() { return SourceVersion.latestSupported(); }\n'
  + '  @Override public boolean process(Set<? extends TypeElement> annotations, RoundEnvironment round) {\n'
  + '    if (done) { return false; }\n'
  + '    done = true;\n'
  + '    try (Writer w = processingEnv.getFiler().createSourceFile("GeneratedHello").openWriter()) {\n'
  + '      w.write("public class GeneratedHello {}");\n'
  + '    } catch (java.io.IOException e) {\n'
  + '      throw new RuntimeException(e);\n'
  + '    }\n'
  + '    return false;\n'
  + '  }\n'
  + '}\n';

/** The project folder of the fixture: a folder of its own under the scratch folder. */
function projectFolderOf(scratchFolder) {
  return join(scratchFolder, PROJECT_NAME);
}

/** The folder where the processor is compiled and packed. */
function processorFolderOf(scratchFolder) {
  return join(scratchFolder, 'apt-proc');
}

function jarOf(scratchFolder) {
  return join(processorFolderOf(scratchFolder), 'processor.jar');
}

function classpathFileOf(jar) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<classpath>\n'
    + '  <classpathentry kind="src" path="src"/>\n'
    + `  <classpathentry kind="lib" path="${jar}"/>\n`
    + '  <classpathentry kind="output" path="bin"/>\n'
    + '</classpath>\n';
}

function writeFileMaking(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/**
 * The lines of the Problems view text that say a class cannot be resolved.
 * @param {string} problemsText the text of the Problems view
 * @param {string} className the simple name of the class
 * @returns {string[]} the matching lines, trimmed
 */
export function unresolvedProblems(problemsText, className) {
  return problemsText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.includes(`${className} cannot be resolved`));
}

/**
 * The READ line for the annotation-processing setting.
 * @param {{problemsText: string, settingSeen: boolean}} input the Problems text and whether the setting was written
 * @returns {string} the ok line, or a FAIL line cut to 160 characters
 */
export function annotationReading({ problemsText, settingSeen }) {
  if (!settingSeen) {
    return `${READ} FAIL the setting was not written to the settings file`.slice(0, 160);
  }
  const problems = unresolvedProblems(problemsText, PROBLEM_NAME);
  if (problems.length > 0) {
    const cut = problems[0].slice(0, 120);
    return `${READ} FAIL ${PROBLEM_NAME} cannot be resolved with the setting true: ${cut}`.slice(0, 160);
  }
  return `${READ} ok no ${PROBLEM_NAME} problem with the setting true`;
}

/**
 * Writes the fixture folder apt-proj under the scratch folder: its .project, its .classpath (naming the processor jar), and
 * src/Hello.java. When a javac and a jar are next to the java program it also compiles the processor, writes its service entry
 * and packs processor.jar. Without them it writes the project files and says why.
 * @param {{scratchFolder: string, javaCommand: string}} input the scratch folder and the java program
 * @returns {{ok: true} | {ok: false, reason: string}} ok false names the missing javac or jar
 */
export function prepareAnnotationFixture({ scratchFolder, javaCommand }) {
  const project = projectFolderOf(scratchFolder);
  writeFileMaking(join(project, '.project'), PROJECT_FILE);
  writeFileMaking(join(project, '.classpath'), classpathFileOf(jarOf(scratchFolder)));
  writeFileMaking(join(project, 'src', 'Hello.java'), HELLO_SOURCE);

  const binFolder = dirname(javaCommand);
  const javac = join(binFolder, 'javac');
  const jar = join(binFolder, 'jar');
  if (!existsSync(javac) || !existsSync(jar)) {
    return { ok: false, reason: `no javac or jar next to ${javaCommand}` };
  }
  const processorFolder = processorFolderOf(scratchFolder);
  const source = join(processorFolder, 'gen', 'GenProcessor.java');
  writeFileMaking(source, PROCESSOR_SOURCE);
  const classes = join(processorFolder, 'classes');
  mkdirSync(classes, { recursive: true });
  execFileSync(javac, ['-d', classes, source]);
  writeFileMaking(join(classes, 'META-INF', 'services', 'javax.annotation.processing.Processor'), 'gen.GenProcessor\n');
  execFileSync(jar, ['cf', jarOf(scratchFolder), '-C', classes, '.']);
  return { ok: true };
}

/** A palette command: F1, its title typed as `jawata Java: <title>`, Enter (as the window check runs them). */
async function runPalette(page, sleep, title) {
  await page.keyboard.press('F1');
  await sleep(500);
  await page.keyboard.type(`jawata Java: ${title}`);
  await sleep(500);
  await page.keyboard.press('Enter');
  await sleep(1500);
}

/**
 * Runs the annotation-processing setting in the window: imports the fixture folder, writes the setting, compiles, opens Hello.java,
 * reads the Problems view, takes the picture, prints the READ line.
 * @param {object} context the driver's context: page, say, picture, sleep, wait, javaCommand, homeFolder, scratchFolder, openFolder
 * @returns {Promise<boolean>} true when the reading is ok
 */
export async function runAnnotationSetting(context) {
  const { page, say, picture, sleep, wait, homeFolder, javaCommand, scratchFolder } = context;
  if (!existsSync(jarOf(scratchFolder))) {
    await picture(page, 'java-setting-annotation-processing');
    say(`${READ} FAIL no javac or jar next to ${javaCommand}`);
    return false;
  }
  let step = 'import the fixture folder';
  try {
    await runPalette(page, sleep, 'Import Java Projects into Workspace');
    await context.openFolder(page, projectFolderOf(scratchFolder));

    step = 'write the setting';
    const settingsFile = join(homeFolder, '.theia', 'settings.json');
    mkdirSync(dirname(settingsFile), { recursive: true });
    const existing = existsSync(settingsFile) ? JSON.parse(readFileSync(settingsFile, 'utf8')) : {};
    existing[SETTING_KEY] = true;
    writeFileSync(settingsFile, `${JSON.stringify(existing, null, 2)}\n`);
    await sleep(wait.settleMs);

    step = 'compile the workspace';
    await runPalette(page, sleep, 'Compile Workspace');

    step = 'open Hello.java';
    await context.pressChord(page, 'Control+P');
    await sleep(300);
    await page.keyboard.type('Hello.java');
    await sleep(300);
    await page.keyboard.press('Enter');
    await sleep(300);

    step = 'open the Problems view';
    await page.keyboard.press('F1');
    await sleep(300);
    await page.keyboard.type('View: Toggle Problems');
    await sleep(300);
    await page.keyboard.press('Enter');

    step = 'wait for the Problems view to settle';
    let problemsText = '';
    const deadline = Date.now() + wait.docMs;
    for (;;) {
      problemsText = await page.evaluate(() => document.querySelector('.theia-problems-container')?.innerText ?? '');
      if (unresolvedProblems(problemsText, PROBLEM_NAME).length === 0 || Date.now() >= deadline) break;
      await sleep(wait.pollMs);
    }

    step = 'read the reading';
    const pageText = await page.evaluate(() => document.body.innerText);
    await picture(page, 'java-setting-annotation-processing');
    let line = annotationReading({ problemsText, settingSeen: true });
    if (line.startsWith(`${READ} ok`) && !pageText.includes('Hello.java')) {
      line = `${READ} FAIL Hello.java of apt-proj is not open in the editor`;
    }
    say(line);
    return line.startsWith(`${READ} ok`);
  } catch (error) {
    await picture(page, 'java-setting-annotation-processing');
    say(`${READ} FAIL ${step}: ${String(error.message ?? error).slice(0, 160)}`);
    return false;
  }
}
