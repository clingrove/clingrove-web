import { Provider, inject } from '@angular/core';
import { SCHEDULER_CENTERS } from '@clingrove/scheduler';
import { map } from 'rxjs';

import { AdminCentersApi } from '../admin/admin-api';

/** The active centers of the organization. Only an Org Admin may read them from this API. */
export const SCHEDULER_CENTERS_PROVIDER: Provider = {
  provide: SCHEDULER_CENTERS,
  useFactory: () =>
    inject(AdminCentersApi)
      .list(0, 100, true)
      .pipe(map((page) => page.content)),
};
