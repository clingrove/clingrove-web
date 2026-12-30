import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ClgConfirmService } from './confirm-dialog';
import { ClgDialogService } from './dialog';

describe('ClgConfirmService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: { ask: 'إيقاف {{name}}؟', yes: 'إيقاف', title: 'تأكيد' } },
          translocoConfig: { availableLangs: ['ar'], defaultLang: 'ar' },
          preloadLangs: true,
        }),
      ],
      providers: [provideZonelessChangeDetection()],
    });
  });

  afterEach(() => TestBed.inject(ClgDialogService).closeAll());

  function ask(emphasis?: string) {
    const answers: boolean[] = [];
    TestBed.inject(ClgConfirmService)
      .ask({
        titleKey: 'title',
        messageKey: 'ask',
        confirmKey: 'yes',
        params: { name: 'أ' },
        emphasis,
      })
      .subscribe((ok) => answers.push(ok));
    TestBed.tick();
    return answers;
  }

  function button(id: string): HTMLButtonElement {
    return document.querySelector<HTMLButtonElement>(
      `.cdk-overlay-container [data-testid="${id}"]`,
    )!;
  }

  it('shows the message with its parameters and answers true on confirm', () => {
    const answers = ask();
    expect(
      document.querySelector('.cdk-overlay-container [data-testid="confirm-message"]')?.textContent,
    ).toContain('إيقاف أ؟');
    button('confirm-ok').click();
    expect(answers).toEqual([true]);
  });

  it('shows the emphasized value in bold, in the same message', () => {
    ask('أ');
    const message = document.querySelector(
      '.cdk-overlay-container [data-testid="confirm-message"]',
    )!;
    expect(message.textContent).toContain('إيقاف أ؟');
    expect(message.querySelector('strong')?.textContent).toBe('أ');
  });

  it('is one alertdialog, named by its title', () => {
    ask();
    const dialogs = document.querySelectorAll(
      '.cdk-overlay-container :is([role="dialog"], [role="alertdialog"])',
    );
    expect(dialogs.length).toBe(1);
    expect(dialogs[0].getAttribute('role')).toBe('alertdialog');
    expect(dialogs[0].getAttribute('aria-modal')).toBe('true');
    const title = document.getElementById(dialogs[0].getAttribute('aria-labelledby') ?? '');
    expect(title?.textContent?.trim()).toBe('تأكيد');
  });

  it('answers false on cancel', () => {
    const answers = ask();
    button('confirm-cancel').click();
    expect(answers).toEqual([false]);
  });
});
