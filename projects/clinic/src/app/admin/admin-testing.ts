import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../testing';
import { GovernorateItem, OrganizationProfile, Specialty } from './admin.models';

/** Test data and helpers shared by the admin specs. */

export const GOVERNORATES: GovernorateItem[] = [
  { code: 'CAI', nameAr: 'القاهرة', nameEn: 'Cairo' },
  { code: 'GIZ', nameAr: 'الجيزة', nameEn: 'Giza' },
];

export const SPECIALTIES: Specialty[] = [
  {
    id: 's1',
    catalogCode: 'DENTISTRY',
    nameAr: 'طب الأسنان',
    nameEn: 'Dentistry',
    active: true,
    version: 0,
  },
  { id: 's2', catalogCode: null, nameAr: 'تجميل', nameEn: 'Aesthetics', active: false, version: 1 },
];

export const PROFILE: OrganizationProfile = {
  id: 'org-1',
  legalNameAr: 'عيادات النيل',
  legalNameEn: 'Nile Clinics',
  commercialRegistrationNo: '12345',
  taxRegistrationNo: '123456789',
  etaActivityCode: null,
  facilityLicenseType: null,
  facilityLicenseNo: null,
  facilityLicenseExpiry: null,
  governorateCode: 'CAI',
  city: 'Nasr City',
  address: '1 Abbas St',
  phone: '+20223456789',
  email: 'info@nile.example',
  representative: {
    nameAr: 'أحمد علي',
    nameEn: 'Ahmed Ali',
    title: null,
    mobile: '+201001234567',
    email: null,
  },
  subscriptionPlan: 'BASIC',
  defaultLocale: 'ar',
  status: 'ACTIVE',
  version: 3,
};

export interface AdminHarness<T> {
  fixture: ComponentFixture<T>;
  backend: HttpTestingController;
  el: HTMLElement;
  t: (key: string) => string;
}

export function setUp<T>(component: Type<T>): AdminHarness<T> {
  TestBed.configureTestingModule({
    imports: [component, translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  const backend = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(component);
  const transloco = TestBed.inject(TranslocoService);
  return {
    fixture,
    backend,
    el: fixture.nativeElement as HTMLElement,
    t: (key) => transloco.translate(key),
  };
}

/** Types into the input named `field` (ClgInput puts the field path in `name`). */
export function type(el: HTMLElement, field: string, value: string): void {
  const input = el.querySelector<HTMLInputElement>(`input[name="${field}"]`);
  if (!input) {
    throw new Error(`no input ${field}`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

export function click(el: HTMLElement, testId: string, index = 0): void {
  const button = el.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)[index];
  if (!button) {
    throw new Error(`no ${testId}`);
  }
  button.click();
}

export function texts(el: HTMLElement, testId: string): string[] {
  return [...el.querySelectorAll(`[data-testid="${testId}"]`)].map(
    (e) => e.textContent?.trim() ?? '',
  );
}

export function problem(status: number, code: string, extra: object = {}) {
  return {
    body: { type: 'about:blank', status, code, title: 'server title', ...extra },
    opts: { status, statusText: 'x' },
  };
}
