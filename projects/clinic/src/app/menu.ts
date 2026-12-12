import { ClgMenuItem } from '@clingrove/ui';

export const ORG_ADMIN = 'ORG_ADMIN';
export const CENTER_ADMIN = 'CENTER_ADMIN';
export const RECEPTIONIST = 'RECEPTIONIST';
export const DOCTOR = 'DOCTOR';

/** Clinic side menu. */
export const CLINIC_MENU: readonly ClgMenuItem[] = [
  { labelKey: 'menu.patients', route: '/patients', roles: [RECEPTIONIST, DOCTOR] },
  { labelKey: 'menu.profile', route: '/admin/profile', roles: [ORG_ADMIN] },
  { labelKey: 'menu.specialties', route: '/admin/specialties', roles: [ORG_ADMIN] },
  { labelKey: 'menu.centers', route: '/admin/centers', roles: [ORG_ADMIN] },
  { labelKey: 'menu.doctors', route: '/admin/doctors', roles: [ORG_ADMIN] },
];
