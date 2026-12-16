import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ClgSwitch } from './switch.directive';

@Component({
  imports: [ClgSwitch],
  template: `<label><input type="checkbox" clgSwitch [checked]="on" /> Active</label>`,
})
class Host {
  on = true;
}

describe('ClgSwitch', () => {
  it('is a checkbox with the switch role and its label', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    expect(input.getAttribute('role')).toBe('switch');
    expect(input.checked).toBeTrue();
    expect(input.labels?.[0].textContent?.trim()).toBe('Active');
    input.click();
    expect(input.checked).toBeFalse();
  });
});
