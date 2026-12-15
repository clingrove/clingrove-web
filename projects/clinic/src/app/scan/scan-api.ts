import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable } from 'rxjs';

/** Desk ID scan API (LLD-PAT-01 §4.3, §4.5). */
export const SCAN_SESSIONS_API = '/api/v1/scan-sessions';

/** Header of the phone's pairing token. */
export const PAIRING_TOKEN_HEADER = 'X-Pairing-Token';

export type ScanSessionStatus = 'WAITING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED';

/** Why a scan FAILED: the card could not be read, or the reader (OCR) was down. */
export type ScanFailureReason = 'UNREADABLE' | 'CARD_NOT_FOUND' | 'UNAVAILABLE';

/** One field read from the card: the text (null when nothing was read) and a confidence 0..1. */
export interface ScanField {
  value: string | null;
  confidence: number;
}

/** What clingrove-ocr reads from an Egyptian National ID. Religion is never read. */
export interface IdCardFields {
  nameAr: ScanField | null;
  nationalId: ScanField | null;
  address: ScanField | null;
  occupation: ScanField | null;
  maritalStatus: ScanField | null;
  /** ISO yyyy-MM-dd. */
  cardExpiry: ScanField | null;
}

export type IdCardFieldKey = keyof IdCardFields;

export const ID_CARD_FIELDS: readonly IdCardFieldKey[] = [
  'nameAr',
  'nationalId',
  'address',
  'occupation',
  'maritalStatus',
  'cardExpiry',
];

/** Fields under this confidence are highlighted for the receptionist to check. */
export const LOW_CONFIDENCE = 0.8;

export interface ScanSessionCreated {
  id: string;
  status: ScanSessionStatus;
  expiresAt: string;
  /** What the QR encodes: app.<domain>/scan/<pairingToken>. */
  pairingUrl: string;
}

export interface ScanSessionView {
  id: string;
  status: ScanSessionStatus;
  expiresAt: string;
  resultExpiresAt: string | null;
  fields: IdCardFields | null;
  /** Set on a FAILED session; older servers leave it out. */
  failureReason?: ScanFailureReason | null;
}

export interface ScanUploaded {
  id: string;
  status: ScanSessionStatus;
}

/** Desk polling: every 2 s, for at most the 5 min the pairing lives. */
export interface ScanPolling {
  intervalMs: number;
  maxMs: number;
}

export const SCAN_POLLING = new InjectionToken<ScanPolling>('SCAN_POLLING', {
  factory: () => ({ intervalMs: 2000, maxMs: 5 * 60 * 1000 }),
});

/**
 * The pairing token is `<sessionId>.<orgId>.<secret>`: the phone finds its session from it.
 * Null when it is not well formed.
 */
export function sessionIdOf(token: string | null | undefined): string | null {
  const parts = (token ?? '').split('.');
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return parts.length === 3 && uuid.test(parts[0]) && /^[A-Za-z0-9_-]{43}$/.test(parts[2])
    ? parts[0]
    : null;
}

function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

@Injectable({ providedIn: 'root' })
export class ScanApi {
  private readonly http = inject(HttpClient);

  /** Desk (receptionist token): opens a session, 5 min single-use pairing. */
  create(): Observable<ScanSessionCreated> {
    return this.http.post<ScanSessionCreated>(SCAN_SESSIONS_API, null, { context: quiet() });
  }

  /** Desk: polls its session. */
  get(id: string): Observable<ScanSessionView> {
    return this.http.get<ScanSessionView>(`${SCAN_SESSIONS_API}/${id}`, { context: quiet() });
  }

  /**
   * Phone (no login, pairing token only): uploads the card's front and back. The images travel
   * in this request only; nothing is kept in the browser.
   */
  upload(token: string, front: Blob, back: Blob): Observable<ScanUploaded> {
    const id = sessionIdOf(token);
    const body = new FormData();
    body.append('front', front, fileName(front, 'front'));
    body.append('back', back, fileName(back, 'back'));
    return this.http.post<ScanUploaded>(`${SCAN_SESSIONS_API}/${id}/upload`, body, {
      context: quiet(),
      headers: { [PAIRING_TOKEN_HEADER]: token },
    });
  }
}

function fileName(blob: Blob, side: string): string {
  return `${side}.${blob.type === 'image/png' ? 'png' : 'jpg'}`;
}
