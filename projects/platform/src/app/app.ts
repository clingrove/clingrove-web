import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService, ClgUserMenu } from '@clingrove/auth';
import { ClgShell } from '@clingrove/ui';

import { PLATFORM_MENU } from './menu';

@Component({
  selector: 'app-root',
  imports: [ClgShell, ClgUserMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-shell
      [menu]="menu"
      [languageInHeader]="!auth.isAuthenticated()"
      [roles]="auth.roles()"
      productLabelKey="app.productLabel"
    >
      @if (auth.isAuthenticated()) {
        <clg-user-menu clgShellActions />
      }
    </clg-shell>
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly menu = PLATFORM_MENU;
}
