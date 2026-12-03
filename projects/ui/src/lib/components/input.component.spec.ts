import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { FormErrorsService } from '../http/form-errors.service';
import { ClgInput } from './input.component';

@Component({
  imports: [ClgInput, ReactiveFormsModule],
  template: `<clg-input field="name" [formControl]="name" />`,
})
class Host {
  readonly name = new FormControl('a');
}

describe('ClgInput', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { ar: {} } })],
      providers: [provideZonelessChangeDetection()],
    });
  });

  it("shows the server's field error and clears it when the user types", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('a');
    expect(el.querySelector('[data-testid="input-error"]')).toBeNull();

    TestBed.inject(FormErrorsService).set([{ field: 'name', message: 'الاسم مطلوب' }]);
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="input-error"]')?.textContent?.trim()).toBe(
      'الاسم مطلوب',
    );
    expect(input.getAttribute('aria-invalid')).toBe('true');

    input.value = 'ab';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.name.value).toBe('ab');
    expect(el.querySelector('[data-testid="input-error"]')).toBeNull();
  });
});
