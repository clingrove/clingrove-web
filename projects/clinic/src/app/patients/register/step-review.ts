import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgSectionCard } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { GOVERNORATES, NATIONALITIES } from './reference';
import { RegisterStepKey, RegisterStore } from './register.store';

/** Review: what will be sent, by step, each with "Edit". IDs are shown masked. */
@Component({
  selector: 'app-step-review',
  imports: [TranslocoPipe, ClgButton, ClgSectionCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid items-start gap-4 xl:grid-cols-2" data-testid="review">
      @for (section of sections(); track section.step) {
        <clg-section-card
          [titleKey]="'patients.register.steps.' + section.step"
          [attr.data-testid]="'review-' + section.step"
        >
          <button
            clgButton
            clgSectionCardActions
            variant="ghost"
            type="button"
            [attr.aria-label]="
              ('patients.register.edit' | transloco) +
              ' ' +
              ('patients.register.steps.' + section.step | transloco)
            "
            (click)="edit.emit(section.step)"
          >
            <svg class="size-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path
                d="m5.433 13.917 1.262-3.155A4 4 0 0 1 7.58 9.42l6.92-6.918a2.121 2.121 0 0 1 3 3l-6.92 6.918c-.383.383-.84.685-1.343.886l-3.154 1.262a.5.5 0 0 1-.65-.65Z"
              />
              <path
                d="M3.5 5.75c0-.69.56-1.25 1.25-1.25H10A.75.75 0 0 0 10 3H4.75A2.75 2.75 0 0 0 2 5.75v9.5A2.75 2.75 0 0 0 4.75 18h9.5A2.75 2.75 0 0 0 17 15.25V10a.75.75 0 0 0-1.5 0v5.25c0 .69-.56 1.25-1.25 1.25h-9.5c-.69 0-1.25-.56-1.25-1.25v-9.5Z"
              />
            </svg>
            {{ 'patients.register.edit' | transloco }}
          </button>
          <dl class="-my-3 divide-y divide-ink-100">
            @for (row of section.rows; track row.key) {
              <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-4 py-3">
                <dt class="text-sm text-ink-600">{{ row.key | transloco }}</dt>
                <dd class="font-medium text-ink-900">
                  @if (row.keys) {
                    @for (key of row.keys; track $index; let last = $last) {
                      {{ key | transloco }}{{ last ? '' : '، ' }}
                    }
                  } @else {
                    <span [attr.dir]="row.ltr ? 'ltr' : null">{{ row.value }}</span>
                  }
                </dd>
              </div>
            }
          </dl>
        </clg-section-card>
      }
    </div>
  `,
})
export class StepReview {
  private readonly store = inject(RegisterStore);
  private readonly language = inject(LanguageService);

  readonly edit = output<RegisterStepKey>();

  /** Built when the review step is shown (the stepper re-creates it on selection). */
  protected readonly sections = computed(() => {
    // Read the value signals so the summary follows edits.
    this.store.identityValue();
    this.store.personalValue();
    const ar = this.language.language() === 'ar';
    const body = this.store.toRequest();
    const name = (
      list: readonly { code: string; nameAr: string; nameEn: string }[],
      code?: string,
    ) => {
      const item = list.find((i) => i.code === code);
      return item ? (ar ? item.nameAr : item.nameEn) : (code ?? '—');
    };
    const mask = (value?: string) =>
      value ? value.slice(0, 2) + '•'.repeat(Math.max(0, value.length - 4)) + value.slice(-2) : '—';
    const sections: {
      step: RegisterStepKey;
      /** `value` is shown as is; `keys` are translated in the template, so they follow the language once its file has loaded. */
      rows: { key: string; value?: string; keys?: string[]; ltr?: boolean }[];
    }[] = [
      {
        step: 'identity',
        rows: [
          {
            key: 'patients.register.identity.type',
            keys: [`patients.register.identity.kinds.${body.identity.kind}`],
          },
          { key: 'patients.register.review.number', value: mask(body.identity.number), ltr: true },
          {
            key: 'patients.register.identity.nationality',
            value: name(NATIONALITIES, body.nationality),
          },
        ],
      },
      {
        step: 'personal',
        rows: [
          { key: 'patients.fields.nameAr', value: body.nameAr },
          { key: 'patients.register.personal.nameEn', value: body.nameEn ?? '—', ltr: true },
          {
            key: 'patients.register.personal.gender',
            keys: [`patients.register.gender.${this.store.personalValue().gender || 'none'}`],
          },
          {
            key: 'patients.register.personal.dateOfBirth',
            value: this.store.personalValue().dateOfBirth || '—',
            ltr: true,
          },
        ],
      },
      {
        step: 'contact',
        rows: [
          { key: 'patients.fields.mobile', value: body.mobile, ltr: true },
          {
            key: 'patients.register.contact.governorate',
            value: name(GOVERNORATES, body.address.governorateCode),
          },
          {
            key: 'patients.register.contact.emergency',
            value: body.emergencyContacts.map((c) => c.name).join('، ') || '—',
          },
        ],
      },
    ];
    if (this.store.isMinor()) {
      sections.push({
        step: 'guardians',
        rows: [
          {
            key: 'patients.register.steps.guardians',
            value:
              this.store.guardians
                .getRawValue()
                .map((g) => g.nameAr)
                .join('، ') || '—',
          },
        ],
      });
    }
    sections.push(
      {
        step: 'coverage',
        rows: [
          {
            key: 'patients.register.steps.coverage',
            ...(body.coverages.length
              ? { value: body.coverages.map((c) => c.memberNo).join(', ') }
              : { keys: ['patients.register.coverage.selfPay'] }),
          },
        ],
      },
      {
        step: 'consent',
        rows: [
          {
            key: 'patients.register.review.consents',
            keys: body.consents.map((c) => `patients.register.consent.types.${c.type}`),
          },
        ],
      },
    );
    return sections;
  });
}
