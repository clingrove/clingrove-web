import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ClgButton } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AuthService } from './auth.service';

/** Full name of the signed-in user and a logout button, for the app header. */
@Component({
  selector: 'clg-user-menu',
  imports: [TranslocoPipe, ClgButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center gap-3">
      <span class="text-sm font-medium text-slate-700" data-testid="user-name">
        {{ auth.user()?.fullName }}
      </span>
      <button clgButton type="button" (click)="auth.logout()">
        {{ 'common.auth.logout' | transloco }}
      </button>
    </div>
  `,
})
export class ClgUserMenu {
  protected readonly auth = inject(AuthService);
}
