/** Clinic settings shapes of patient-service (LLD-PAT-03 §4, §6, §8). */

export type PayerType = 'INSURANCE' | 'CORPORATE';
export const PAYER_TYPES: readonly PayerType[] = ['INSURANCE', 'CORPORATE'];

/** A payer of the org's catalog; disabled payers cannot be chosen for a new coverage. */
export interface Payer {
  id: string;
  type: PayerType;
  nameAr: string;
  nameEn: string;
  active: boolean;
  version: number;
}

/** A referral source of the org; disabled ones cannot be chosen for a new patient. */
export interface ReferralSource {
  id: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
  version: number;
}

export interface PayerRequest {
  type: PayerType;
  nameAr: string;
  nameEn: string;
}

export interface ReferralSourceRequest {
  nameAr: string;
  nameEn: string;
}

/** The check-in QR of one center (LLD-PAT-02 §4.1): `checkInUrl` is what the QR encodes. */
export interface IntakeQr {
  centerId: string;
  nameAr: string;
  nameEn: string;
  tokenVersion: number;
  checkInUrl: string;
}

/** Which settings list a page shows. */
export type SettingsKind = 'payers' | 'referral-sources';
