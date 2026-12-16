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

@Component({
  imports: [ClgInput, ReactiveFormsModule],
  template: `<clg-input field="email" hintKey="help" [error]="error" [formControl]="email" />`,
})
class HintHost {
  readonly email = new FormControl('');
  error: string | null = null;
}

@Component({
  imports: [ClgInput, ReactiveFormsModule],
  template: `<clg-input
    field="nameAr"
    labelKey="label"
    dir="rtl"
    lang="ar"
    [formControl]="name"
  />`,
})
class ArabicFieldHost {
  readonly name = new FormControl('');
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

  it('shows the hint under the field and links it, with the error, to the input', async () => {
    const fixture = TestBed.createComponent(HintHost);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input') as HTMLInputElement;
    const hint = el.querySelector('[data-testid="input-hint"]')!;
    expect(hint.textContent).toContain('help');
    expect(input.getAttribute('aria-describedby')).toBe(hint.id);

    fixture.componentInstance.error = 'Required.';
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    const error = el.querySelector('[data-testid="input-error"]')!;
    expect(input.getAttribute('aria-describedby')).toBe(`${hint.id} ${error.id}`);
  });

  it('puts dir and lang on the box only, so the label keeps the page language', async () => {
    const fixture = TestBed.createComponent(ArabicFieldHost);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const host = el.querySelector('clg-input')!;
    expect(host.getAttribute('lang')).toBeNull();
    expect(host.getAttribute('dir')).toBeNull();
    const input = el.querySelector('input')!;
    expect(input.getAttribute('lang')).toBe('ar');
    expect(input.getAttribute('dir')).toBe('rtl');
  });
});
