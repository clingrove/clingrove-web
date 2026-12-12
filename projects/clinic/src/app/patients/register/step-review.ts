import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton } from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { GOVERNORATES, NATIONALITIES } from './reference';
import { RegisterStepKey, RegisterStore } from './register.store';

/** Review: what will be sent, by step, each with "Edit". IDs are shown masked. */
@Component({
  selector: 'app-step-review',
  imports: [TranslocoPipe, ClgButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4" data-testid="review">
      @for (section of sections(); track section.step) {
        <section
          class="flex flex-col gap-2 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
          [attr.data-testid]="'review-' + section.step"
        >
          <header class="flex items-center gap-2">
            <h3 class="flex-1 text-base font-semibold text-ink-900">
              {{ 'patients.register.steps.' + section.step | transloco }}
            </h3>
            <button clgButton variant="ghost" type="button" (click)="edit.emit(section.step)">
              {{ 'patients.register.edit' | transloco }}
            </button>
          </header>
          <dl class="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            @for (row of section.rows; track row.key) {
              <dt class="text-ink-600">{{ row.key | transloco }}</dt>
              <dd class="text-ink-900" [attr.dir]="row.ltr ? 'ltr' : null">{{ row.value }}</dd>
            }
          </dl>
        </section>
      }
    </div>
  `,
})
export class StepReview {
  private readonly store = inject(RegisterStore);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  readonly edit = output<RegisterStepKey>();

  /** Built when the review step is shown (the stepper re-creates it on selection). */
  protected readonly sections = computed(() => {
    // Read the value signals so the summary follows edits.
    this.store.identityValue();
    this.store.personalValue();
    const lang = this.language.language();
    const ar = lang === 'ar';
    const label = (key: string) => this.transloco.translate(key, {}, lang);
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
      rows: { key: string; value: string; ltr?: boolean }[];
    }[] = [
      {
        step: 'identity',
        rows: [
          {
            key: 'patients.register.identity.type',
            value: label(`patients.register.identity.kinds.${body.identity.kind}`),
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
            value: label(`patients.register.gender.${this.store.personalValue().gender || 'none'}`),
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
            value: body.coverages.length
              ? body.coverages.map((c) => c.memberNo).join(', ')
              : label('patients.register.coverage.selfPay'),
          },
        ],
      },
      {
        step: 'consent',
        rows: [
          {
            key: 'patients.register.review.consents',
            value: body.consents
              .map((c) => label(`patients.register.consent.types.${c.type}`))
              .join('، '),
          },
        ],
      },
    );
    return sections;
  });
}
