import { ClgMenuItem } from '@clingrove/ui';

export const ORG_ADMIN = 'ORG_ADMIN';
export const CENTER_ADMIN = 'CENTER_ADMIN';

/** Clinic side menu. Doctors is a placeholder until its screen is built. */
export const CLINIC_MENU: readonly ClgMenuItem[] = [
  { labelKey: 'menu.profile', route: '/admin/profile', roles: [ORG_ADMIN] },
  { labelKey: 'menu.specialties', route: '/admin/specialties', roles: [ORG_ADMIN] },
  { labelKey: 'menu.centers', route: '/admin/centers', roles: [ORG_ADMIN] },
  { labelKey: 'menu.doctors', roles: [ORG_ADMIN, CENTER_ADMIN], disabled: true },
];
