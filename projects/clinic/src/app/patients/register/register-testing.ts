import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Type, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';
import { problemDetailsInterceptor } from '@clingrove/ui';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../../testing';
import { RECEPTIONIST } from '../../menu';
import { CENTER_A } from '../patients-testing';
import { RegisterStore } from './register.store';

/** Test data and helpers shared by the register specs. */

/** Male, born 1990-01-15, Cairo (01). */
export const ADULT_NID = '29001150101234';
/** Female, born 2015-06-10, Cairo: a minor until 2033. */
export const MINOR_NID = '31506100112345';
/** Male adult guardian, born 1985-03-02, Giza (21). */
export const GUARDIAN_NID = '28503022101235';

@Component({ template: '' })
class Blank {}

export const TEST_ROUTES: Routes = [
  { path: 'patients', component: Blank },
  { path: '**', component: Blank },
];

export interface RegisterHarness<T> {
  fixture: ComponentFixture<T>;
  el: HTMLElement;
  backend: HttpTestingController;
  t: (key: string, params?: object) => string;
  /** The store the component sees (the page's own for RegisterPage). */
  store: () => RegisterStore;
  useLanguage(lang: 'ar' | 'en'): Promise<void>;
}

/** A receptionist with these centers; Arabic first. Steps get a RegisterStore of their own. */
export async function setUpRegister<T>(
  component: Type<T>,
  options: { centerIds?: string[]; providers?: unknown[] } = {},
): Promise<RegisterHarness<T>> {
  const centerIds = options.centerIds ?? [CENTER_A];
  TestBed.configureTestingModule({
    imports: [component, translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter(TEST_ROUTES),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      RegisterStore,
      {
        provide: AuthService,
        useValue: {
          isAuthenticated: signal(true),
          roles: signal([RECEPTIONIST]),
          centerIds: signal(centerIds),
          hasRole: (role: string) => role === RECEPTIONIST,
        },
      },
      ...((options.providers ?? []) as never[]),
    ],
  });
  const transloco = TestBed.inject(TranslocoService);
  const language = TestBed.inject(LanguageService);
  language.use('ar', false);
  const backend = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(component);
  await fixture.whenStable();
  return {
    fixture,
    el: fixture.nativeElement as HTMLElement,
    backend,
    t: (key, params) => transloco.translate(key, params ?? {}),
    store: () => fixture.debugElement.injector.get(RegisterStore),
    async useLanguage(lang) {
      language.use(lang, false);
      await fixture.whenStable();
    },
  };
}

/** Picks an option of the select named `field`. */
export function choose(el: HTMLElement, field: string, value: string): void {
  const select = el.querySelector<HTMLSelectElement>(`select[name="${field}"]`);
  if (!select) {
    throw new Error(`no select ${field}`);
  }
  select.value = value;
  select.dispatchEvent(new Event('change'));
  select.dispatchEvent(new Event('blur'));
}

/** The error shown under the input or select named `field`, or null. */
export function errorOf(el: HTMLElement, field: string): string | null {
  const control = el.querySelector(`[name="${field}"]`);
  if (!control) {
    throw new Error(`no field ${field}`);
  }
  const host = control.closest('clg-input, clg-select');
  return (
    host
      ?.querySelector('[data-testid="input-error"], [data-testid="select-error"]')
      ?.textContent?.trim() ?? null
  );
}

export function testId(el: HTMLElement, id: string): HTMLElement | null {
  return el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
}

/** Valid data in every step for an adult with a National ID. */
export function fillAdult(store: RegisterStore): void {
  store.identity.patchValue({ choice: 'NATIONAL_ID', nationalId: ADULT_NID });
  store.personal.patchValue({ nameAr: 'محمد أحمد علي', nameEn: 'Mohamed Ahmed Ali' });
  store.contact.patchValue({ mobile: '01001234567', governorateCode: 'CAI' });
  store.addEmergencyContact();
  store.contact.controls.emergencyContacts
    .at(0)
    .setValue({ name: 'أحمد علي', relationship: 'أخ', mobile: '01112345678' });
  store.consent.patchValue({ dataProcessing: true });
}

/** Valid data in every step for a child without ID, with one guardian. */
export function fillChildWithoutId(store: RegisterStore): void {
  store.identity.patchValue({ choice: 'NO_ID_MINOR' });
  store.personal.patchValue({
    nameAr: 'محمد أحمد محمد',
    nameEn: 'Mohamed Ahmed Mohamed',
    gender: 'MALE',
    dateOfBirth: '2020-05-01',
  });
  store.contact.patchValue({ mobile: '01001234567', governorateCode: 'GIZ' });
  store.addGuardian();
  store.guardians.at(0).patchValue({
    relationship: 'FATHER',
    nameAr: 'أحمد محمد',
    mobile: '01012345678',
    idType: 'NATIONAL_ID',
    idNumber: GUARDIAN_NID,
  });
  store.consent.patchValue({ dataProcessing: true });
}

export interface RegisterPageHarness<T> extends Omit<RegisterHarness<T>, 'fixture'> {
  router: Router;
  page: () => T;
  stable(): Promise<void>;
}

/** The register page at `url` through the router (route param, RouterLink, navigation). */
export async function setUpRegisterPage<T>(
  page: Type<T>,
  url: string,
  options: { centerIds?: string[]; before?: () => void } = {},
): Promise<RegisterPageHarness<T>> {
  const centerIds = options.centerIds ?? [CENTER_A];
  TestBed.configureTestingModule({
    imports: [translocoTesting()],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([
        { path: 'patients/register', component: page },
        { path: 'patients/:id/register', component: page },
        ...TEST_ROUTES,
      ]),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      {
        provide: AuthService,
        useValue: {
          isAuthenticated: signal(true),
          roles: signal([RECEPTIONIST]),
          centerIds: signal(centerIds),
          hasRole: (role: string) => role === RECEPTIONIST,
        },
      },
    ],
  });
  const transloco = TestBed.inject(TranslocoService);
  const language = TestBed.inject(LanguageService);
  language.use('ar', false);
  options.before?.();
  const harness = await RouterTestingHarness.create(url);
  const stable = () => harness.fixture.whenStable();
  return {
    el: harness.fixture.nativeElement as HTMLElement,
    backend: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
    t: (key, params) => transloco.translate(key, params ?? {}),
    page: () => harness.routeDebugElement!.componentInstance as T,
    store: () => harness.routeDebugElement!.injector.get(RegisterStore),
    stable,
    async useLanguage(lang) {
      language.use(lang, false);
      await stable();
    },
  };
}
