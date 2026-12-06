import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { CLG_LOGO_ARTWORK, ClgLogoTone, ClgLogoVariant } from './brand-logos';
import { ClgLogo } from './logo.component';

@Component({
  imports: [ClgLogo],
  template: `<clg-logo [variant]="variant()" [tone]="tone()" [decorative]="decorative()" />`,
})
class Host {
  readonly variant = signal<ClgLogoVariant>('horizontal');
  readonly tone = signal<ClgLogoTone>('color');
  readonly decorative = signal(false);
}

describe('ClgLogo', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: { common: { brand: { logoAlt: 'شعار كلينغروف' } } } },
          translocoConfig: { availableLangs: ['ar'], defaultLang: 'ar' },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
  });

  const variants: ClgLogoVariant[] = ['icon', 'mark', 'wordmark', 'horizontal', 'stacked'];
  for (const variant of variants) {
    it(`renders the ${variant} artwork`, async () => {
      const fixture = TestBed.createComponent(Host);
      fixture.componentInstance.variant.set(variant);
      await fixture.whenStable();
      const svg = (fixture.nativeElement as HTMLElement).querySelector('svg') as SVGElement;
      const art = CLG_LOGO_ARTWORK[variant];
      expect(svg.getAttribute('viewBox')).toBe(`0 0 ${art.width} ${art.height}`);
      expect(svg.querySelectorAll('path').length).toBe(art.shapes.length);
    });
  }

  it('is a labelled image by default and hidden when decorative', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg') as SVGElement;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('شعار كلينغروف');
    expect(svg.getAttribute('aria-hidden')).toBeNull();

    fixture.componentInstance.decorative.set(true);
    await fixture.whenStable();
    expect(svg.getAttribute('role')).toBeNull();
    expect(svg.getAttribute('aria-label')).toBeNull();
    expect(svg.getAttribute('aria-hidden')).toBe('true');
  });

  it('recolours for forest backgrounds and never mirrors', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.variant.set('icon');
    fixture.componentInstance.tone.set('reversed');
    await fixture.whenStable();
    const host = (fixture.nativeElement as HTMLElement).querySelector('clg-logo') as HTMLElement;
    expect(host.getAttribute('dir')).toBe('ltr');
    const [tile, ring] = Array.from(host.querySelectorAll('path'));
    expect(tile.getAttribute('fill')).toBe('#F6F3EA');
    expect(ring.getAttribute('stroke')).toBe('#1F4D3A');
  });

  it('draws the bare mark ring in forest so it shows on paper', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.variant.set('mark');
    await fixture.whenStable();
    const ring = (fixture.nativeElement as HTMLElement).querySelector('path') as SVGPathElement;
    expect(ring.getAttribute('stroke')).toBe('#1F4D3A');
  });
});
