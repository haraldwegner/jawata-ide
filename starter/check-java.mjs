// Command-line check of a Java program against the minimum in the engine's version file.
// Usage: node starter/check-java.mjs <javaCommand> <versionFile>. Exits 0 when ok, 1 when not.
import { checkJava } from './java-check.mjs';

const result = checkJava({ javaCommand: process.argv[2], versionFile: process.argv[3] });
process.stdout.write(`${result.message}\n`);
process.exit(result.ok ? 0 : 1);
