import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SHARED_TRANSLATIONS } from '@clingrove/i18n';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';

import { ClgPagination } from './pagination.component';

@Component({
  imports: [ClgPagination],
  template: `
    <div [attr.dir]="dir()">
      <clg-pagination
        [page]="page()"
        [size]="size()"
        [totalElements]="total()"
        [totalPages]="pages()"
        [disabled]="disabled()"
        (pageChange)="pageEvents.push($event)"
        (sizeChange)="sizeEvents.push($event)"
      />
    </div>
  `,
})
class Host {
  readonly dir = signal<'rtl' | 'ltr'>('rtl');
  readonly page = signal(0);
  readonly size = signal(20);
  readonly total = signal(45);
  readonly pages = signal(3);
  readonly disabled = signal(false);
  readonly pageEvents: number[] = [];
  readonly sizeEvents: number[] = [];
}

describe('ClgPagination', () => {
  async function render() {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: SHARED_TRANSLATIONS.ar, en: SHARED_TRANSLATIONS.en },
          translocoConfig: {
            availableLangs: ['ar', 'en'],
            defaultLang: 'ar',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement>(id: string) =>
      el.querySelector<T>(`[data-testid="pagination-${id}"]`)!;
    const text = (id: string) => q(id).textContent!.replace(/\s+/g, ' ').trim();
    return { fixture, host: fixture.componentInstance, el, q, text };
  }

  it('AR / RTL: page, total, size and a labelled nav; previous is off on the first page', async () => {
    const { el, q, text } = await render();
    expect(el.querySelector('nav')?.getAttribute('aria-label')).toBe('التنقّل بين الصفحات');
    expect(text('page')).toBe('صفحة 1 من 3');
    expect(text('total')).toBe('الإجمالي: 45');
    expect(text('previous')).toBe('السابق');
    expect(text('next')).toBe('التالي');
    expect(q<HTMLButtonElement>('previous').disabled).toBeTrue();
    expect(q<HTMLButtonElement>('next').disabled).toBeFalse();
    const select = q<HTMLSelectElement>('size');
    expect([...select.options].map((o) => o.value)).toEqual(['20', '50', '100']);
    expect(select.value).toBe('20');
    expect(el.querySelector(`label[for="${select.id}"]`)?.textContent?.trim()).toBe('لكل صفحة');
    // The arrows mirror in RTL.
    expect(q('next').querySelector('svg')?.getAttribute('class')).toContain('rtl:-scale-x-100');
  });

  it('EN: texts follow the language', async () => {
    const { fixture, text } = await render();
    fixture.componentInstance.dir.set('ltr');
    TestBed.inject(TranslocoService).setActiveLang('en');
    await fixture.whenStable();
    expect(text('page')).toBe('Page 1 of 3');
    expect(text('total')).toBe('Total: 45');
    expect(text('previous')).toBe('Previous');
    expect(text('next')).toBe('Next');
    TestBed.inject(TranslocoService).setActiveLang('ar');
  });

  it('emits the next and previous page; next is off on the last page', async () => {
    const { fixture, host, q } = await render();
    q('next').click();
    expect(host.pageEvents).toEqual([1]);
    host.page.set(2);
    await fixture.whenStable();
    expect(q<HTMLButtonElement>('next').disabled).toBeTrue();
    q('previous').click();
    expect(host.pageEvents).toEqual([1, 1]);
  });

  it('emits a new size', async () => {
    const { host, q } = await render();
    const select = q<HTMLSelectElement>('size');
    select.value = '50';
    select.dispatchEvent(new Event('change'));
    expect(host.sizeEvents).toEqual([50]);
  });

  it('is keyboard reachable native controls, all off while disabled', async () => {
    const { fixture, host, q } = await render();
    for (const id of ['previous', 'next']) {
      expect(q(id).tagName).toBe('BUTTON');
      expect(q(id).getAttribute('type')).toBe('button');
    }
    host.disabled.set(true);
    await fixture.whenStable();
    expect(q<HTMLButtonElement>('next').disabled).toBeTrue();
    expect(q<HTMLSelectElement>('size').disabled).toBeTrue();
  });

  it('an empty list reads page 1 of 1 with both buttons off', async () => {
    const { fixture, host, q, text } = await render();
    host.total.set(0);
    host.pages.set(0);
    await fixture.whenStable();
    expect(text('page')).toBe('صفحة 1 من 1');
    expect(q<HTMLButtonElement>('previous').disabled).toBeTrue();
    expect(q<HTMLButtonElement>('next').disabled).toBeTrue();
  });
});
