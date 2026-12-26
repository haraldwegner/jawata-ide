// The jawata brand: the About dialog and the welcome page's frame are replaced through their own bindings; no file inside Theia's packages is edited.
import { AboutDialog } from '@theia/core/lib/browser/about-dialog';
import { GettingStartedWidget } from '@theia/getting-started/lib/browser/getting-started-widget';
import * as React from '@theia/core/shared/react';
import { ContainerModule, injectable, decorate } from '@theia/core/shared/inversify';
import { BRAND, BRAND_CSS } from './brand.js';

class JawataAboutDialog extends AboutDialog {
  renderHeader() {
    return React.createElement(
      React.Fragment,
      null,
      React.createElement('span', { className: 'jawata-mark', dangerouslySetInnerHTML: { __html: BRAND.markSvg } }),
      React.createElement('p', null, BRAND.aboutLine),
      super.renderHeader(),
    );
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
