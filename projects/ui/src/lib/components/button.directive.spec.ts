import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ClgButton, ClgButtonVariant } from './button.directive';

@Component({
  imports: [ClgButton],
  template: `
    <button clgButton type="button" class="w-full" data-testid="default">ok</button>
    <button clgButton type="button" data-testid="variant" [variant]="variant()">ok</button>
  `,
})
class Host {
  readonly variant = signal<ClgButtonVariant>('primary');
}

describe('ClgButton', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const get = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        `[data-testid="${id}"]`,
      )!;
    return { fixture, get };
  }

  it('applies the base classes and keeps the element own classes', () => {
    const { get } = setup();
    const button = get('default');
    expect(button.classList).toContain('rounded-md');
    expect(button.classList).toContain('w-full');
  });

  it('defaults to the secondary (outlined) variant', () => {
    const { get } = setup();
    const button = get('default');
    expect(button.dataset['variant']).toBe('secondary');
    expect(button.classList).toContain('border-forest-700');
    expect(button.classList).toContain('text-forest-700');
    expect(button.classList).not.toContain('bg-forest-700');
  });

  const expected: Record<ClgButtonVariant, string[]> = {
    primary: ['bg-forest-700', 'text-paper'],
    secondary: ['text-forest-700', 'border-forest-700'],
    accent: ['bg-gold-400', 'text-forest-900'],
    ghost: ['border-transparent', 'text-forest-700'],
    danger: ['bg-danger-700', 'text-surface'],
    'danger-ghost': ['border-transparent', 'text-danger-700'],
    neutral: ['border-ink-400', 'text-ink-800'],
    warning: ['bg-amber-50', 'text-amber-800'],
  };

  for (const [variant, classes] of Object.entries(expected) as [ClgButtonVariant, string[]][]) {
    it(`applies the ${variant} variant classes`, () => {
      const { fixture, get } = setup();
      fixture.componentInstance.variant.set(variant);
      fixture.detectChanges();
      const button = get('variant');
      expect(button.dataset['variant']).toBe(variant);
      for (const cls of classes) {
        expect(button.classList).toContain(cls);
      }
    });
  }

  it('drops the previous variant classes when the variant changes', () => {
    const { fixture, get } = setup();
    fixture.componentInstance.variant.set('danger');
    fixture.detectChanges();
    const button = get('variant');
    expect(button.classList).toContain('bg-danger-700');
    expect(button.classList).not.toContain('bg-forest-700');
  });

  it('uses only theme colour tokens', () => {
    const { get } = setup();
    expect(get('default').className).not.toMatch(/teal-|slate-|#[0-9a-f]{3,6}/i);
  });
});
