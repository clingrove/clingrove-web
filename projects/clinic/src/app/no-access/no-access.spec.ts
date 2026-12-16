import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';

import { translocoTesting } from '../testing';
import { NoAccess } from './no-access';

describe('NoAccess', () => {
  it('explains the missing role and links back to the start page', async () => {
    TestBed.configureTestingModule({
      imports: [NoAccess, translocoTesting()],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(NoAccess);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const t = TestBed.inject(TranslocoService);
    const box = el.querySelector('[data-testid="no-access"]')!;
    expect(box.textContent).toContain(t.translate('app.noAccess.message'));
    expect(box.querySelector('svg')).not.toBeNull();
    const home = box.querySelector<HTMLAnchorElement>('[data-testid="go-home"]')!;
    expect(home.getAttribute('href')).toBe('/');
    expect(home.textContent?.trim()).toBe(t.translate('app.noAccess.home'));
  });
});
