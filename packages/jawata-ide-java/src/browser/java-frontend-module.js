// The Java languages in Monaco: each language id the Java plugin activates on gets its Monaco definition at start, unless Monaco
// already knows it. The definitions and the ids come from the pure decision module and the pinned list.
import * as monaco from '@theia/monaco-editor-core';
import { ContainerModule, decorate, injectable } from '@theia/core/shared/inversify';
import { FrontendApplicationContribution } from '@theia/core/lib/browser';
import { languageDefinitions, javaMonarchRules } from '../common/java-decision.js';
import { LANGUAGE_IDS } from '../common/pinned-lists.js';

class JawataJavaLanguages {
  onStart() {
    const known = monaco.languages.getLanguages().map((language) => language.id);
    for (const definition of languageDefinitions(LANGUAGE_IDS)) {
      if (!known.includes(definition.id)) {
        monaco.languages.register({ ...definition });
        if (definition.id === 'java') monaco.languages.setMonarchTokensProvider(definition.id, javaMonarchRules());
      }
    }
  }
}
decorate(injectable(), JawataJavaLanguages);

export default new ContainerModule((bind) => {
  bind(JawataJavaLanguages).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(JawataJavaLanguages);
});
