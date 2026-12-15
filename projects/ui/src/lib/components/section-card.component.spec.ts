import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ClgAlert } from './alert.component';
import { ClgCheckChip } from './check-chip.directive';
import { ClgSectionCard } from './section-card.component';

@Component({
  imports: [ClgSectionCard, ClgAlert, ClgCheckChip],
  template: `
    <clg-section-card titleKey="card" [titleParams]="{ n: 2 }" [count]="3">
      <button clgSectionCardActions type="button">Remove</button>
      <p data-testid="body">Body</p>
    </clg-section-card>
    <clg-section-card titleKey="card" [count]="0" />
    <clg-alert data-testid="alert">Choose one</clg-alert>
    <label clgCheckChip><input type="checkbox" data-testid="chip" /> <span>Cardiology</span></label>
  `,
})
class Host {}

describe('shared form pieces', () => {
  async function render() {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: { card: 'المركز {{n}}' } },
          translocoConfig: { availableLangs: ['ar'], defaultLang: 'ar' },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('ClgSectionCard shows the title with params, the count, actions in the header and the body', async () => {
    const el = await render();
    const [full, bare] = Array.from(el.querySelectorAll('clg-section-card'));
    expect(full.querySelector('h3')?.textContent?.trim()).toBe('المركز 2');
    expect(full.querySelector('[data-testid="section-card-count"]')?.textContent).toBe('3');
    expect(full.querySelector('header button')?.textContent).toBe('Remove');
    expect(full.querySelector('header + div [data-testid="body"]')).not.toBeNull();
    expect(bare.querySelector('[data-testid="section-card-count"]')).toBeNull();
  });

  it('ClgAlert announces its text', async () => {
    const el = await render();
    const alert = el.querySelector('[data-testid="alert"]');
    expect(alert?.querySelector('[role="alert"]')).not.toBeNull();
    expect(alert?.textContent?.trim()).toBe('Choose one');
  });

  it('ClgCheckChip styles the label and turns green when checked', async () => {
    const el = await render();
    const label = el.querySelector('label')!;
    expect(label.className).toContain('has-checked:border-forest-700');
    expect(label.querySelector('[data-testid="chip"]')).not.toBeNull();
  });
});
