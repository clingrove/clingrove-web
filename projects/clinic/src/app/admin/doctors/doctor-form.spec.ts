import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';

import { SPECIALTIES, click, problem, setUp, type } from '../admin-testing';
import { Doctor, Page } from '../admin.models';
import { cairoToday } from '../validators';
import { DOCTOR, testCenter } from './doctor-testing';
import { DoctorForm } from './doctor-form';

const URL = '/api/v1/admin/doctors';
const CENTERS = [testCenter('c1', ['s1']), testCenter('c2', ['other'])];

function page<T>(content: T[]): Page<T> {
  return { content, page: 0, size: 100, totalElements: content.length, totalPages: 1 };
}

function future(): string {
  const [y, m, d] = cairoToday().split('-');
  return `${Number(y) + 1}-${m}-${d}`;
}

function choose(el: HTMLElement, field: string, value: string): void {
  const select = el.querySelector<HTMLSelectElement>(`select[name="${field}"]`)!;
  select.value = value;
  select.dispatchEvent(new Event('change'));
}

describe('DoctorForm', () => {
  async function render(doctor?: Doctor, lang: 'ar' | 'en' = 'ar') {
    const h = setUp(DoctorForm);
    TestBed.inject(LanguageService).use(lang, false);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    if (doctor) {
      h.fixture.componentRef.setInput('id', doctor.id);
    }
    await h.fixture.whenStable();
    h.backend.expectOne('/api/v1/admin/specialties').flush(SPECIALTIES);
    h.backend.expectOne((r) => r.url === '/api/v1/admin/centers').flush(page(CENTERS));
    if (doctor) {
      h.backend.expectOne(`${URL}/${doctor.id}`).flush(doctor, { headers: { ETag: '"4"' } });
    }
    await h.fixture.whenStable();
    return h;
  }

  function fill(el: HTMLElement) {
    type(el, 'fullNameAr', 'منى حسن');
    type(el, 'fullNameEn', 'Mona Hassan');
    choose(el, 'gender', 'FEMALE');
    choose(el, 'title', 'SPECIALIST');
    choose(el, 'specialtyId', 's1');
    type(el, 'syndicateNo', '12345');
    type(el, 'syndicateCardExpiry', future());
    type(el, 'email', 'Mona@Nile.example');
    type(el, 'mobile', '01001234567');
    type(el, 'nationalId', '29001150101245');
    type(el, 'dateOfBirth', '1990-01-15');
  }

  for (const [lang, name] of [
    ['ar', 'طب الأسنان'],
    ['en', 'Dentistry'],
  ] as const) {
    it(`${lang}: still reads the specialty and center lists (read-only for the Org Admin)`, async () => {
      const h = await render(undefined, lang);
      const options = [
        ...h.el.querySelectorAll<HTMLOptionElement>('select[name="specialtyId"] option'),
      ].map((o) => o.textContent?.trim());
      expect(options).toContain(name);
    });
  }

  it('creates a doctor with centers offering the chosen specialty only', async () => {
    const h = await render();
    fill(h.el);
    await h.fixture.whenStable();
    const options = [...h.el.querySelectorAll<HTMLInputElement>('[data-testid="center-option"]')];
    expect(options.map((o) => o.value)).toEqual(['c1']);
    options[0].click();
    await h.fixture.whenStable();
    click(h.el, 'save');
    const req = h.backend.expectOne((r) => r.url === URL && r.method === 'POST');
    expect(req.request.body).toEqual(
      jasmine.objectContaining({
        email: 'mona@nile.example',
        nationalId: '29001150101245',
        dateOfBirth: '1990-01-15',
        centerIds: ['c1'],
        practiceLicenseNo: null,
      }),
    );
    req.flush(DOCTOR);
  });

  it('does not send when gender or date of birth do not match the National ID', async () => {
    const h = await render();
    fill(h.el);
    choose(h.el, 'gender', 'MALE');
    await h.fixture.whenStable();
    click(h.el, 'save');
    h.backend.expectNone((r) => r.method === 'POST');
    await h.fixture.whenStable();
    expect(h.el.textContent).toContain(h.t('errors.doctor.national-id-mismatch'));
  });

  it('shows a server code on its field (duplicate National ID)', async () => {
    const h = await render();
    fill(h.el);
    click(h.el, 'save');
    const { body, opts } = problem(409, 'doctor.duplicate-national-id');
    h.backend.expectOne((r) => r.method === 'POST').flush(body, opts);
    await h.fixture.whenStable();
    expect(h.el.textContent).toContain(h.t('errors.doctor.duplicate-national-id'));
  });

  it('edit: identity empty, specialty locked while assigned (R-4), no identity sent', async () => {
    const assigned: Doctor = {
      ...DOCTOR,
      centers: [{ id: 'c1', nameAr: 'م', nameEn: 'C1', active: true }],
    };
    const h = await render(assigned);
    expect(h.el.querySelector<HTMLInputElement>('input[name="nationalId"]')!.value).toBe('');
    expect(
      h.el.querySelector<HTMLSelectElement>('select[name="specialtyId"]')!.disabled,
    ).toBeTrue();
    expect(h.el.querySelector('[data-testid="specialty-locked"]')).not.toBeNull();
    click(h.el, 'save');
    const req = h.backend.expectOne((r) => r.method === 'PUT');
    expect(req.request.headers.get('If-Match')).toBe('"4"');
    expect(req.request.body.specialtyId).toBe('s1');
    expect('nationalId' in req.request.body).toBeFalse();
    expect('email' in req.request.body).toBeFalse();
    req.flush(assigned);
  });
});
