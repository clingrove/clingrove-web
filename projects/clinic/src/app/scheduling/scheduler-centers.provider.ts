import { Provider, inject } from '@angular/core';
import { AuthService } from '@clingrove/auth';
import { SCHEDULER_CENTERS, SchedulerCenter } from '@clingrove/scheduler';
import { TranslocoService } from '@jsverse/transloco';
import { Observable, combineLatest, defer, map, take } from 'rxjs';

import { AdminCentersApi } from '../admin/admin-api';
import { ORG_ADMIN } from '../menu';

/**
 * An Org Admin gets the active centers of the organization; only they may read them from the admin
 * API. Anyone else gets their own centers from the token, which has no names: they are numbered, as
 * on the patient pages.
 */
export const SCHEDULER_CENTERS_PROVIDER: Provider = {
  provide: SCHEDULER_CENTERS,
  useFactory: (): Observable<readonly SchedulerCenter[]> => {
    const auth = inject(AuthService);
    const api = inject(AdminCentersApi);
    const transloco = inject(TranslocoService);
    return defer(() =>
      auth.hasRole(ORG_ADMIN)
        ? api.list(0, 100, true).pipe(map((page) => page.content))
        : ownCenters(auth.centerIds(), transloco),
    );
  },
};

function ownCenters(
  ids: readonly string[],
  transloco: TranslocoService,
): Observable<readonly SchedulerCenter[]> {
  const key = 'patients.provisional.centerOption';
  // Selecting a text loads its language first: only the active one is there already.
  return combineLatest([
    transloco.selectTranslate<string>(key, {}, 'ar'),
    transloco.selectTranslate<string>(key, {}, 'en'),
  ]).pipe(
    take(1),
    map(() =>
      ids.map((id, i) => {
        const params = { n: i + 1, id: id.replace(/-/g, '').slice(-6) };
        return {
          id,
          nameAr: transloco.translate(key, params, 'ar'),
          nameEn: transloco.translate(key, params, 'en'),
        };
      }),
    ),
  );
}
