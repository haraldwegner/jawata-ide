// The command that opens the third-party notices page as a read-only tab.
import * as React from '@theia/core/shared/react';
import { ReactWidget } from '@theia/core/lib/browser/widgets/react-widget';
import { FileUri } from '@theia/core/lib/common/file-uri';
import { loadNoticesPage } from './jawata-notices-page.js';

const WIDGET_ID = 'jawata-ide.thirdPartyNotices';
const COMMAND = { id: 'jawata-ide.showThirdPartyNotices', category: 'jawata-ide', label: 'Show Third-Party Notices' };

// A read-only text view: a pre element with its text selectable, no input of any kind.
class NoticesWidget extends ReactWidget {
  constructor(text) {
    super();
    this.text = text;
    this.update();
  }

  render() {
    return React.createElement('pre', {
      style: { whiteSpace: 'pre-wrap', userSelect: 'text', margin: 0, padding: '8px' },
    }, this.text);
  }
}

/**
 * @param {object} shell ApplicationShell
 * @param {object} server ApplicationServer
 * @param {object} fileService FileService
 * @returns {{ registerCommands(registry: { registerCommand(command: object, handler: object): unknown }): void }}
 */
export function createNoticesContribution(shell, server, fileService) {
  return {
    registerCommands(registry) {
      registry.registerCommand(COMMAND, {
        execute: async () => {
          if (await shell.activateWidget(WIDGET_ID)) {
            return;
          }
          const root = await server.getApplicationRoot();
          const page = await loadNoticesPage({
            root,
            readText: async (path) => (await fileService.read(FileUri.create(path))).value,
          });
          const widget = new NoticesWidget(page);
          widget.id = WIDGET_ID;
          widget.title.label = 'Third-Party Notices';
          widget.title.caption = 'Third-Party Notices';
          widget.title.closable = true;
          await shell.addWidget(widget, { area: 'main' });
          await shell.activateWidget(widget.id);
        },
      });
    },
  };
}
