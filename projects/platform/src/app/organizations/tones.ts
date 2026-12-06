import { ClgBadgeTone } from '@clingrove/ui';

import { LoginStatus, OrgStatus } from './organizations.models';

/** Badge tone of an organization status: active is success, suspended needs attention. */
export function statusTone(status: OrgStatus): ClgBadgeTone {
  return status === 'ACTIVE' ? 'success' : 'warning';
}

/** Badge tone of the Org Admin invite (login) status; no invite yet is neutral. */
export function inviteTone(status: LoginStatus | null): ClgBadgeTone {
  switch (status) {
    case 'INVITED':
      return 'success';
    case 'PENDING':
      return 'info';
    case 'FAILED':
      return 'danger';
    default:
      return 'neutral';
  }
}
