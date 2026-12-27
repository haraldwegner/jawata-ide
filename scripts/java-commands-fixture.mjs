// Builds the minimal Maven pom the window check writes for its fixture project.

/**
 * Returns the text of a minimal valid Maven pom for a fixture project: groupId demo, the given artifactId, version 1.0,
 * packaging jar, model version 4.0.0 and release level 21. The text starts at the project element and ends with one newline.
 * @param {string} artifactId the artifact the pom names; must be a non-empty string
 * @returns {string} the pom text
 * @throws {Error} when artifactId is not a non-empty string
 */
export function fixturePom(artifactId) {
  if (typeof artifactId !== 'string' || artifactId.trim() === '') {
    throw new Error('artifactId must be a non-empty string');
  }
  return [
    '<project xmlns="http://maven.apache.org/POM/4.0.0">',
    '  <modelVersion>4.0.0</modelVersion>',
    '  <groupId>demo</groupId>',
    `  <artifactId>${artifactId}</artifactId>`,
    '  <version>1.0</version>',
    '  <packaging>jar</packaging>',
    '  <properties>',
    '    <maven.compiler.release>21</maven.compiler.release>',
    '  </properties>',
    '</project>',
    '',
  ].join('\n');
}
