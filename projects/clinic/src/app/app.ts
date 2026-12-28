import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { AuthService, ClgUserMenu } from '@clingrove/auth';
import { ClgShell } from '@clingrove/ui';
import { filter, map } from 'rxjs';

import { SCHEDULER_ENABLED } from './clinic-config';
import { clinicMenu } from './menu';

@Component({
  selector: 'app-root',
  imports: [ClgShell, ClgUserMenu, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (bare()) {
      <router-outlet />
    } @else {
      <clg-shell [menu]="menu" [languageInHeader]="!auth.isAuthenticated()" [roles]="auth.roles()">
        @if (auth.isAuthenticated()) {
          <clg-user-menu clgShellActions />
        }
      </clg-shell>
    }
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly menu = clinicMenu(inject(SCHEDULER_ENABLED));

  /** Public pages without the shell: the phone scan page (no menu, no user). */
  protected readonly bare = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => isBare(e.urlAfterRedirects)),
    ),
    { initialValue: isBare(inject(DOCUMENT).location.pathname) },
  );
}

function isBare(url: string): boolean {
  return url.startsWith('/scan/');
}
