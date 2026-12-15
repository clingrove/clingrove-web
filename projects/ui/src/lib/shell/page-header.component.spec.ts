import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ClgPageHeader } from './page-header.component';

@Component({
  imports: [ClgPageHeader],
  template: `
    <clg-page-header eyebrowKey="page.eyebrow" titleKey="page.title">
      <p data-testid="lead">Lead</p>
      <button clgPageHeaderActions type="button">New</button>
    </clg-page-header>
    <clg-page-header titleKey="page.title" />
    <clg-page-header eyebrowKey="page.eyebrow">
      <span clgPageHeaderTitle data-testid="name">منشأة العرض</span>
    </clg-page-header>
  `,
})
class Host {}

describe('ClgPageHeader', () => {
  it('shows eyebrow, title, projected text and actions with a gold start edge', async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: { page: { eyebrow: 'العيادة', title: 'الأطباء' } } },
          translocoConfig: { availableLangs: ['ar'], defaultLang: 'ar' },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const [full, bare, projected] = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('clg-page-header'),
    );

    expect(full.querySelector('[data-testid="page-header"]')?.className).toContain(
      'border-gold-400',
    );
    expect(full.querySelector('[data-testid="page-header-eyebrow"]')?.textContent?.trim()).toBe(
      'العيادة',
    );
    expect(full.querySelector('h2')?.textContent?.trim()).toBe('الأطباء');
    expect(full.querySelector('[data-testid="lead"]')).not.toBeNull();
    expect(
      full.querySelector('[data-testid="page-header-actions"] button')?.textContent?.trim(),
    ).toBe('New');

    expect(bare.querySelector('[data-testid="page-header-eyebrow"]')).toBeNull();
    expect(bare.querySelector('h2')?.textContent?.trim()).toBe('الأطباء');

    expect(projected.querySelector('h2 [data-testid="name"]')?.textContent?.trim()).toBe(
      'منشأة العرض',
    );
    expect(projected.querySelector('h2')?.textContent?.trim()).toBe('منشأة العرض');
  });
});
