// The Theia frontend module of jawata-ide-theme: on start the built-in theme jawata-ultra is registered with the theming service.
import { ContainerModule } from '@theia/core/shared/inversify';
import { FrontendApplicationContribution } from '@theia/core/lib/browser';
import { MonacoThemingService } from '@theia/monaco/lib/browser/monaco-theming-service';
import * as data from './jawata-ultra-data.js';
import { registerJawataUltra } from './jawata-ultra-registration.js';
import { CommandContribution } from '@theia/core/lib/common/command';
import { ApplicationShell } from '@theia/core/lib/browser/shell/application-shell';
import { ApplicationServer } from '@theia/core/lib/common/application-protocol';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { createNoticesContribution } from './jawata-notices-contribution.js';

export default new ContainerModule((bind) => {
  bind(FrontendApplicationContribution).toDynamicValue((context) => ({
    initialize() {
      registerJawataUltra(context.container.get(MonacoThemingService), data);
    },
  })).inSingletonScope();
  bind(CommandContribution).toDynamicValue((context) => createNoticesContribution(
    context.container.get(ApplicationShell),
    context.container.get(ApplicationServer),
    context.container.get(FileService),
  )).inSingletonScope();
});
