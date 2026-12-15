import { ClgMenuItem } from '@clingrove/ui';

import { SUPER_USER } from './app.routes';

/** Platform side menu. */
export const PLATFORM_MENU: readonly ClgMenuItem[] = [
  {
    labelKey: 'menu.organizations',
    route: '/organizations',
    roles: [SUPER_USER],
    icon: 'organizations',
  },
];
