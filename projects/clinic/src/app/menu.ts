import { ClgMenuItem } from '@clingrove/ui';

export const ORG_ADMIN = 'ORG_ADMIN';
export const CENTER_ADMIN = 'CENTER_ADMIN';
export const RECEPTIONIST = 'RECEPTIONIST';
export const DOCTOR = 'DOCTOR';

/** Clinic side menu. */
export const CLINIC_MENU: readonly ClgMenuItem[] = [
  { labelKey: 'menu.patients', route: '/patients', roles: [RECEPTIONIST, DOCTOR] },
  { labelKey: 'menu.checkInQr', route: '/patients/check-in-qr', roles: [RECEPTIONIST] },
  { labelKey: 'menu.profile', route: '/admin/profile', roles: [ORG_ADMIN] },
  { labelKey: 'menu.specialties', route: '/admin/specialties', roles: [ORG_ADMIN] },
  { labelKey: 'menu.centers', route: '/admin/centers', roles: [ORG_ADMIN] },
  { labelKey: 'menu.doctors', route: '/admin/doctors', roles: [ORG_ADMIN] },
  { labelKey: 'menu.staff', route: '/admin/staff', roles: [ORG_ADMIN] },
  { labelKey: 'menu.payers', route: '/admin/payers', roles: [ORG_ADMIN] },
  { labelKey: 'menu.referralSources', route: '/admin/referral-sources', roles: [ORG_ADMIN] },
  { labelKey: 'menu.checkInQrAdmin', route: '/admin/check-in-qr', roles: [ORG_ADMIN] },
];
