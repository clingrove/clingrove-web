import { nameSearchKey, toNationalPhone } from '@clingrove/ui';

import { AppointmentSearchRequest } from '../data/scheduler.models';

export const MIN_SEARCH_LENGTH = 3;

/**
 * The search body for what was typed: digits (also Arabic ones) are a mobile, Arabic letters an
 * Arabic name, anything else an English name. null while it is too short.
 */
export function appointmentSearch(typed: string): AppointmentSearchRequest | null {
  const mobile = toNationalPhone(typed);
  if (/^\+?\d+$/.test(mobile)) {
    return mobile.length < MIN_SEARCH_LENGTH ? null : { mobile };
  }
  const key = nameSearchKey(typed);
  return key && Object.values(key)[0].length >= MIN_SEARCH_LENGTH ? key : null;
}
