// The jawata brand: the About dialog and the welcome page's frame are replaced through their own bindings; no file inside Theia's packages is edited.
import { AboutDialog } from '@theia/core/lib/browser/about-dialog';
import { GettingStartedWidget } from '@theia/getting-started/lib/browser/getting-started-widget';
import * as React from '@theia/core/shared/react';
import { ContainerModule, injectable, decorate } from '@theia/core/shared/inversify';
import { BRAND, BRAND_CSS, versionLine } from './brand.js';

class JawataAboutDialog extends AboutDialog {
  // The mark, the about line and the version of the application; no extension list (Theia's renderExtensions is not drawn).
  renderHeader() {
    return React.createElement(
      React.Fragment,
      null,
      React.createElement('span', { className: 'jawata-mark', dangerouslySetInnerHTML: { __html: BRAND.markSvg } }),
      React.createElement('p', null, BRAND.aboutLine),
      React.createElement('p', null, versionLine(this.applicationInfo?.version)),
    );
  }

  renderExtensions() {
    return null;
  }
}
decorate(injectable(), JawataAboutDialog);

class JawataGettingStartedWidget extends GettingStartedWidget {
  renderHeader() {
    return React.createElement(
      'div',
      { className: 'gs-header' },
      React.createElement('span', { className: 'jawata-mark', dangerouslySetInnerHTML: { __html: BRAND.markSvg } }),
      React.createElement('h1', null, BRAND.welcomeLine),
    );
  }

  // The version section of the welcome page: none while the version is the placeholder 0.0.0 or missing, else the line About shows.
  renderVersion() {
    const text = versionLine(this.applicationInfo?.version);
    if (!text) {
      return null;
    }
    return React.createElement(
      'div',
      { className: 'gs-section' },
      React.createElement(
        'div',
        { className: 'gs-action-container' },
        React.createElement('p', { className: 'gs-sub-header' }, text),
      ),
    );
  }
}
decorate(injectable(), JawataGettingStartedWidget);

if (typeof document !== 'undefined' && !document.getElementById('jawata-brand')) {
  const style = document.createElement('style');
  style.id = 'jawata-brand';
  style.textContent = BRAND_CSS;
  document.head.append(style);
}

export default new ContainerModule((bind, unbind, isBound, rebind) => {
  rebind(AboutDialog).to(JawataAboutDialog).inSingletonScope();
  rebind(GettingStartedWidget).to(JawataGettingStartedWidget);
});
