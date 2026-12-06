import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { CLG_BADGE_TONES, ClgBadge, ClgBadgeTone } from './badge.component';

@Component({
  imports: [ClgBadge],
  template: `
    <clg-badge data-testid="default">a</clg-badge>
    <clg-badge class="ms-2" data-testid="tone" [tone]="tone()">b</clg-badge>
  `,
})
class Host {
  readonly tone = signal<ClgBadgeTone>('success');
}

describe('ClgBadge', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const get = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
    return { fixture, get };
  }

  it('is neutral by default and shows its content', () => {
    const { get } = setup();
    expect(get('default').getAttribute('data-tone')).toBe('neutral');
    expect(get('default').classList).toContain('rounded-full');
    expect(get('default').textContent?.trim()).toBe('a');
  });

  it('applies the tone classes, keeps its own classes and follows changes', async () => {
    const { fixture, get } = setup();
    for (const c of CLG_BADGE_TONES.success.split(' ')) {
      expect(get('tone').classList).toContain(c);
    }
    expect(get('tone').classList).toContain('ms-2');
    fixture.componentInstance.tone.set('danger');
    await fixture.whenStable();
    expect(get('tone').getAttribute('data-tone')).toBe('danger');
    expect(get('tone').classList).toContain('bg-danger-50');
  });
});
