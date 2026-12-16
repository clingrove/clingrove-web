import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ClgAlert } from './alert.component';

@Component({
  imports: [ClgAlert],
  template: `
    <clg-alert data-testid="error">Failed</clg-alert>
    <clg-alert tone="success" data-testid="done">Done</clg-alert>
    <clg-alert tone="warning" data-testid="warn">Careful</clg-alert>
  `,
})
class Host {}

describe('ClgAlert', () => {
  it('announces errors as alerts and success politely, as a status', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const error = el.querySelector('[data-testid="error"] p')!;
    const done = el.querySelector('[data-testid="done"] p')!;
    expect(error.getAttribute('role')).toBe('alert');
    expect(error.textContent?.trim()).toBe('Failed');
    expect(done.getAttribute('role')).toBe('status');
    expect(done.className).toContain('bg-forest-50');
    const warn = el.querySelector('[data-testid="warn"] p')!;
    expect(warn.getAttribute('role')).toBe('note');
    expect(warn.className).toContain('bg-gold-50');
  });
});
