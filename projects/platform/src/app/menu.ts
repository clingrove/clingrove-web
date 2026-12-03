import { ClgMenuItem } from '@clingrove/ui';

import { SUPER_USER } from './app.routes';

/** Platform side menu. Placeholder until the Organizations screen is built. */
export const PLATFORM_MENU: readonly ClgMenuItem[] = [
  { labelKey: 'menu.organizations', roles: [SUPER_USER], disabled: true },
];
