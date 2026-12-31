import { ClgMenuItem } from '@clingrove/ui';

export const ORG_ADMIN = 'ORG_ADMIN';
export const CENTER_ADMIN = 'CENTER_ADMIN';
export const RECEPTIONIST = 'RECEPTIONIST';
export const DOCTOR = 'DOCTOR';

const SCHEDULING_GROUP = 'menu.groups.scheduling';

/** Clinic side menu, grouped: front desk, scheduling, organization, people, settings. */
const CLINIC_MENU: readonly ClgMenuItem[] = [
  {
    labelKey: 'menu.patients',
    route: '/patients',
    roles: [RECEPTIONIST, DOCTOR],
    icon: 'patients',
    groupKey: 'menu.groups.frontDesk',
  },
  {
    labelKey: 'menu.checkInQr',
    route: '/patients/check-in-qr',
    roles: [RECEPTIONIST],
    icon: 'qr',
    groupKey: 'menu.groups.frontDesk',
  },
  {
    labelKey: 'menu.schedule',
    route: '/scheduling/schedule',
    roles: [RECEPTIONIST, DOCTOR, ORG_ADMIN],
    icon: 'schedule',
    groupKey: SCHEDULING_GROUP,
  },
  {
    labelKey: 'menu.appointments',
    route: '/scheduling/appointments',
    roles: [RECEPTIONIST, DOCTOR],
    icon: 'appointments',
    groupKey: SCHEDULING_GROUP,
  },
  {
    labelKey: 'menu.scheduleConfiguration',
    route: '/scheduling/configuration',
    roles: [ORG_ADMIN],
    icon: 'settings',
    groupKey: SCHEDULING_GROUP,
  },
  {
    labelKey: 'menu.profile',
    route: '/admin/profile',
    roles: [ORG_ADMIN],
    icon: 'profile',
    groupKey: 'menu.groups.organization',
  },
  {
    labelKey: 'menu.specialties',
    route: '/admin/specialties',
    roles: [ORG_ADMIN],
    icon: 'specialties',
    groupKey: 'menu.groups.organization',
  },
  {
    labelKey: 'menu.centers',
    route: '/admin/centers',
    roles: [ORG_ADMIN],
    icon: 'centers',
    groupKey: 'menu.groups.organization',
  },
  {
    labelKey: 'menu.doctors',
    route: '/admin/doctors',
    roles: [ORG_ADMIN],
    icon: 'doctors',
    groupKey: 'menu.groups.people',
  },
  {
    labelKey: 'menu.staff',
    route: '/admin/staff',
    roles: [ORG_ADMIN],
    icon: 'staff',
    groupKey: 'menu.groups.people',
  },
  {
    labelKey: 'menu.payers',
    route: '/admin/payers',
    roles: [ORG_ADMIN],
    icon: 'payers',
    groupKey: 'menu.groups.settings',
  },
  {
    labelKey: 'menu.referralSources',
    route: '/admin/referral-sources',
    roles: [ORG_ADMIN],
    icon: 'referrals',
    groupKey: 'menu.groups.settings',
  },
  {
    labelKey: 'menu.checkInQrAdmin',
    route: '/admin/check-in-qr',
    roles: [ORG_ADMIN],
    icon: 'qr',
    groupKey: 'menu.groups.settings',
  },
];

/**
 * The side menu, without the Scheduling section when `schedulerEnabled` is off. Only what is
 * shown: access is decided by the route guards.
 */
export function clinicMenu(schedulerEnabled: boolean): readonly ClgMenuItem[] {
  return schedulerEnabled
    ? CLINIC_MENU
    : CLINIC_MENU.filter((item) => item.groupKey !== SCHEDULING_GROUP);
}
