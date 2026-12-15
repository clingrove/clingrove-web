import { ClgBadgeTone } from '@clingrove/ui';

import { LoginStatus, OrgStatus } from './organizations.models';

/** Badge tone of an organization status: active is success, suspended needs attention. */
export function statusTone(status: OrgStatus): ClgBadgeTone {
  return status === 'ACTIVE' ? 'success' : 'warning';
}

/**
 * Badge tone of the Org Admin invite (login) status. Green is kept for "Active" organizations, so
 * an invite never looks the same as an active organization: sent and waiting for the admin is
 * info, still being sent or disabled is neutral, a failed send is danger.
 */
export function inviteTone(status: LoginStatus | null): ClgBadgeTone {
  switch (status) {
    case 'INVITED':
      return 'info';
    case 'FAILED':
      return 'danger';
    default:
      return 'neutral';
  }
}
