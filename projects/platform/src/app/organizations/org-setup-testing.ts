import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Language, LanguageService } from '@clingrove/i18n';
import { Center, ClgDialogService, Specialty, problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../testing';

/** Test data and helpers shared by the specialties and centers specs. */

export const ORG_URL = '/api/v1/platform/organizations/o-1';
export const SPECIALTIES_URL = `${ORG_URL}/specialties`;
export const CENTERS_URL = `${ORG_URL}/centers`;
export const GOVERNORATES_URL = '/api/v1/platform/reference/governorates';

export const GOVERNORATES = [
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

export const CENTER: Center = {
  id: 'c1',
  nameAr: 'فرع مدينة نصر',
  nameEn: 'Nasr City',
  mohLicenseNo: 'MOH-1',
  mohLicenseExpiry: '2030-01-01',
  licenseExpired: false,
  etaBranchCode: null,
  governorate: GOVERNORATES[0],
  city: 'Cairo',
  address: '1 Abbas St',
  phone: '+20223456789',
  specialties: [{ id: 's1', nameAr: 'طب الأسنان', nameEn: 'Dentistry', active: true }],
  active: true,
  version: 2,
};

export function page<T>(content: T[]) {
  return { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 };
}

export interface Harness<T> {
  fixture: ComponentFixture<T>;
  backend: HttpTestingController;
  el: HTMLElement;
  t: (key: string, params?: Record<string, unknown>) => string;
}

/** Creates the component in `lang` (Arabic, RTL, by default); inputs are set before the first render. */
export function setUp<T>(
  component: Type<T>,
  inputs: Record<string, unknown> = {},
  lang: Language = 'ar',
): Harness<T> {
  TestBed.configureTestingModule({
    imports: [component, translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  TestBed.inject(LanguageService).use(lang, false);
  const backend = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  const transloco = TestBed.inject(TranslocoService);
  return {
    fixture,
    backend,
    el: fixture.nativeElement as HTMLElement,
    t: (key, params) => transloco.translate(key, params),
  };
}

/** Closes the dialogs and puts the document back to the default language. */
export function tearDown(h: Harness<unknown> | undefined): void {
  TestBed.inject(ClgDialogService).closeAll();
  TestBed.inject(LanguageService).use('ar', false);
  h?.backend.verify();
}

/** Types into the input named `field` (ClgInput puts the field path in `name`). */
export function type(root: ParentNode, field: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(`input[name="${field}"]`);
  if (!input) {
    throw new Error(`no input ${field}`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

export function click(root: ParentNode, testId: string, index = 0): void {
  const element = root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)[index];
  if (!element) {
    throw new Error(`no ${testId}`);
  }
  element.click();
}

export function texts(root: ParentNode, testId: string): string[] {
  return [...root.querySelectorAll(`[data-testid="${testId}"]`)].map(
    (e) => e.textContent?.trim() ?? '',
  );
}

/** The CDK overlay, where dialogs render. */
export function overlay(): HTMLElement {
  return document.querySelector<HTMLElement>('.cdk-overlay-container') ?? document.body;
}

export function problem(status: number, code: string, extra: object = {}) {
  return {
    body: { type: 'about:blank', status, code, title: 'server title', ...extra },
    opts: { status, statusText: 'x' },
  };
}
