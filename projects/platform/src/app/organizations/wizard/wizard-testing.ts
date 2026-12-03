import { Type, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../../testing';
import { GovernorateItem, SpecialtyCatalogItem } from '../organizations.models';
import { OrganizationWizardStore } from './organization-wizard.store';

/** Test data and helpers shared by the wizard specs. */

export const CATALOG: SpecialtyCatalogItem[] = [
  { code: 'DENTISTRY', nameAr: 'طب الأسنان', nameEn: 'Dentistry', sortOrder: 1 },
  { code: 'DERMATOLOGY', nameAr: 'الجلدية', nameEn: 'Dermatology', sortOrder: 2 },
];

export const GOVERNORATES: GovernorateItem[] = [
  { code: 'CAI', nameAr: 'القاهرة', nameEn: 'Cairo' },
  { code: 'GIZ', nameAr: 'الجيزة', nameEn: 'Giza' },
];

/** Male, born 1990-01-01, Cairo. */
export const NATIONAL_ID = '29001010123457';

export interface StepHarness<T> {
  fixture: ComponentFixture<T>;
  store: OrganizationWizardStore;
  el: HTMLElement;
  t: (key: string) => string;
}

export async function renderStep<T>(component: Type<T>): Promise<StepHarness<T>> {
  TestBed.configureTestingModule({
    imports: [component, translocoTesting()],
    providers: [provideZonelessChangeDetection(), OrganizationWizardStore],
  });
  const store = TestBed.inject(OrganizationWizardStore);
  store.catalog.set(CATALOG);
  store.governorates.set(GOVERNORATES);
  const fixture = TestBed.createComponent(component);
  await fixture.whenStable();
  const transloco = TestBed.inject(TranslocoService);
  return {
    fixture,
    store,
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

/** Fills every step with valid data: org "A", Dentistry, one center, Org Admin (not a doctor). */
export function fillValid(store: OrganizationWizardStore): void {
  store.organization.setValue({
    legalNameAr: 'مؤسسة أ',
    legalNameEn: 'A',
    commercialRegistrationNo: '12345',
    taxRegistrationNo: '123456789',
    etaActivityCode: '',
    facilityLicenseType: '',
    facilityLicenseNo: '',
    facilityLicenseExpiry: '',
    governorateCode: 'CAI',
    city: 'مدينة نصر',
    address: 'شارع 1',
    phone: '0223456789',
    email: 'Info@A.example',
    representative: {
      nameAr: 'أحمد',
      nameEn: 'Ahmed',
      title: '',
      mobile: '+20 100 123 4567',
      email: '',
    },
    subscriptionPlan: 'TRIAL',
    defaultLocale: 'ar',
  });
  store.organization.markAsDirty();
  store.toggleCatalogSpecialty('DENTISTRY', true);
  const center = store.centers.at(0);
  center.patchValue({
    nameAr: 'مدينة نصر',
    nameEn: 'Nasr City',
    mohLicenseNo: 'MOH-1',
    mohLicenseExpiry: '2099-06-30',
    governorateCode: 'CAI',
    city: 'القاهرة',
    address: 'شارع 2',
    phone: '01001234567',
  });
  store.toggleCenterSpecialty(center, 'DENTISTRY', true);
  store.orgAdmin.patchValue({
    fullNameAr: 'سارة',
    fullNameEn: 'Sara',
    email: 'Sara@A.example',
    mobile: '01112345678',
  });
}
