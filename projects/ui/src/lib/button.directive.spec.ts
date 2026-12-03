import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ClgButton } from './button.directive';

@Component({
  imports: [ClgButton],
  template: `<button clgButton type="button">ok</button>`,
})
class Host {}

describe('ClgButton', () => {
  it('applies the base classes', () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(button?.classList).toContain('rounded-md');
  });
});
