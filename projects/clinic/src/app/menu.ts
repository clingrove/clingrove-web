import { ClgMenuItem } from '@clingrove/ui';

export const ORG_ADMIN = 'ORG_ADMIN';
export const CENTER_ADMIN = 'CENTER_ADMIN';

/** Clinic side menu. Placeholders until their screens are built. */
export const CLINIC_MENU: readonly ClgMenuItem[] = [
  { labelKey: 'menu.organization', roles: [ORG_ADMIN], disabled: true },
  { labelKey: 'menu.specialties', roles: [ORG_ADMIN], disabled: true },
  { labelKey: 'menu.centers', roles: [ORG_ADMIN, CENTER_ADMIN], disabled: true },
  { labelKey: 'menu.doctors', roles: [ORG_ADMIN, CENTER_ADMIN], disabled: true },
];
