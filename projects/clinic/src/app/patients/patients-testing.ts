import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';
import { problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { AdminHarness } from '../admin/admin-testing';
import { translocoTesting } from '../testing';
import { PatientSummary } from './patients.models';

export const CENTER_A = '11111111-1111-1111-1111-aaaaaaaaaaaa';
export const CENTER_B = '22222222-2222-2222-2222-bbbbbbbbbbbb';

export const REGISTERED: PatientSummary = {
  id: 'p1',
  status: 'REGISTERED',
  fullNameAr: 'منى أحمد علي',
  fullNameEn: 'Mona Ahmed Ali',
  gender: 'FEMALE',
  dateOfBirth: '1990-01-15',
  mobile: '+201001234567',
  mrn: '0000123-0',
  nationalIdMasked: '2900115*****34',
  passportMasked: null,
  passportCountry: null,
  registeredCenterId: CENTER_A,
  provisionalExpiresAt: null,
};

export const PROVISIONAL: PatientSummary = {
  ...REGISTERED,
  id: 'p2',
  status: 'PROVISIONAL',
  fullNameAr: 'كريم حسن',
  fullNameEn: 'Karim Hassan',
  gender: null,
  dateOfBirth: null,
  mrn: null,
  nationalIdMasked: null,
  provisionalExpiresAt: '2027-01-11T00:00:00Z',
};

export const INACTIVE: PatientSummary = { ...REGISTERED, id: 'p3', status: 'INACTIVE' };

export interface PatientHarness<T> extends AdminHarness<T> {
  /** Switches the UI language (Transloco + LanguageService) and re-renders. */
  useLanguage(lang: 'ar' | 'en'): Promise<void>;
}

/** Like the admin setUp, with a signed-in user of these roles and centers. */
export function setUpPatients<T>(
  component: Type<T>,
  user: { roles: string[]; centerIds?: string[] },
): PatientHarness<T> {
  TestBed.configureTestingModule({
    imports: [component, translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      {
        provide: AuthService,
        useValue: {
          isAuthenticated: signal(true),
          roles: signal(user.roles),
          centerIds: signal(user.centerIds ?? []),
          hasRole: (role: string) => user.roles.includes(role),
        },
      },
    ],
  });
  const transloco = TestBed.inject(TranslocoService);
  const language = TestBed.inject(LanguageService);
  language.use('ar', false);
  const backend = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(component);
  return {
    fixture,
    backend,
    el: fixture.nativeElement as HTMLElement,
    t: (key) => transloco.translate(key),
    async useLanguage(lang) {
      language.use(lang, false);
      await fixture.whenStable();
    },
  };
}

/** Rendered texts of an element, whitespace collapsed: a small, readable DOM snapshot. */
export function snapshot(el: Element, selector: string): string[] {
  return [...el.querySelectorAll(selector)].map((e) =>
    (e.textContent ?? '').replace(/\s+/g, ' ').trim(),
  );
}
