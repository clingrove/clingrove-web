import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgSectionCard } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { GOVERNORATES, NATIONALITIES } from './reference';
import { RegisterStepKey, RegisterStore } from './register.store';

/** One line of the review: `value` is shown as is; `keys` are translated in the template. */
interface ReviewRow {
  key: string;
  value?: string;
  keys?: string[];
  ltr?: boolean;
}

/** A titled block inside a section, e.g. one guardian. */
interface ReviewGroup {
  titleKey: string;
  titleParams: Record<string, unknown>;
  rows: ReviewRow[];
}

interface ReviewSection {
  /** Unique per section: "address" is its own section but is edited in the Contact step. */
  id: string;
  step: RegisterStepKey;
  titleKey: string;
  rows: ReviewRow[];
  groups?: ReviewGroup[];
}

/** A row with something to show: an empty or hidden field is not listed. */
function filled(row: ReviewRow): boolean {
  return !!row.keys?.length || !!row.value;
}

/** First two and last two characters; the rest as dots. */
export function maskId(value?: string): string {
  return value
    ? value.slice(0, 2) + '•'.repeat(Math.max(0, value.length - 4)) + value.slice(-2)
    : '—';
}

/**
 * Review (LLD-PAT-01 §4.4): what will be sent, by step, each with "Edit" back to its step. IDs are
 * shown masked. Built from the current form values (RegisterStore.formChanges), so an edit made
 * in a step is always what the review shows and what Register sends.
 */
@Component({
  selector: 'app-step-review',
  imports: [NgTemplateOutlet, TranslocoPipe, ClgButton, ClgSectionCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid items-start gap-4 xl:grid-cols-2" data-testid="review">
      @for (section of sections(); track section.id) {
        <clg-section-card [titleKey]="section.titleKey" [attr.data-testid]="'review-' + section.id">
          <button
            clgButton
            clgSectionCardActions
            variant="ghost"
            type="button"
            [attr.data-testid]="'edit-' + section.id"
            [attr.aria-label]="
              ('patients.register.edit' | transloco) + ' ' + (section.titleKey | transloco)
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
          @if (section.groups) {
            <div class="flex flex-col gap-5">
              @for (group of section.groups; track $index) {
                <section data-testid="review-guardian" class="flex flex-col gap-1">
                  <h4 class="text-sm font-semibold text-forest-800">
                    {{ group.titleKey | transloco: group.titleParams }}
                  </h4>
                  <ng-container *ngTemplateOutlet="rowList; context: { $implicit: group.rows }" />
                </section>
              } @empty {
                <p class="text-ink-600">—</p>
              }
            </div>
          } @else {
            <ng-container *ngTemplateOutlet="rowList; context: { $implicit: section.rows }" />
          }
        </clg-section-card>
      }
    </div>

    <ng-template #rowList let-rows>
      <dl class="-my-3 divide-y divide-ink-100">
        @for (row of rows; track row.key) {
          <div
            class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-4 py-3"
            data-testid="review-row"
          >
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
    </ng-template>
  `,
})
export class StepReview {
  private readonly store = inject(RegisterStore);
  private readonly language = inject(LanguageService);

  readonly edit = output<RegisterStepKey>();

  /** Sections without the rows left empty (an optional field not filled). */
  protected readonly sections = computed((): ReviewSection[] =>
    this.allSections().map((s) => ({
      ...s,
      rows: s.rows.filter(filled),
      groups: s.groups?.map((g) => ({ ...g, rows: g.rows.filter(filled) })),
    })),
  );

  private readonly allSections = computed((): ReviewSection[] => {
    // Any change in any step rebuilds the summary from the form as it is now.
    this.store.formChanges();
    const ar = this.language.language() === 'ar';
    const body = this.store.toRequest();
    const personal = this.store.personal.getRawValue();
    const name = (
      list: readonly { code: string; nameAr: string; nameEn: string }[],
      code?: string,
    ) => {
      const item = list.find((i) => i.code === code);
      return item ? (ar ? item.nameAr : item.nameEn) : code || '—';
    };
    const sections: ReviewSection[] = [
      {
        id: 'identity',
        step: 'identity',
        titleKey: 'patients.register.steps.identity',
        rows: [
          {
            key: 'patients.register.identity.type',
            keys: [`patients.register.identity.kinds.${body.identity.kind}`],
          },
          {
            key: 'patients.register.review.number',
            value: body.identity.number && maskId(body.identity.number),
            ltr: true,
          },
          {
            key: 'patients.register.identity.nationality',
            value: name(NATIONALITIES, body.nationality),
          },
        ],
      },
      {
        id: 'personal',
        step: 'personal',
        titleKey: 'patients.register.steps.personal',
        rows: [
          { key: 'patients.fields.nameAr', value: body.nameAr || '—' },
          { key: 'patients.register.personal.nameEn', value: body.nameEn, ltr: true },
          {
            key: 'patients.register.personal.gender',
            keys: [`patients.register.gender.${personal.gender || 'none'}`],
          },
          {
            key: 'patients.register.personal.dateOfBirth',
            value: personal.dateOfBirth,
            ltr: true,
          },
          // Not sent for a minor (hidden in the Personal step), so not listed either.
          ...(body.maritalStatus
            ? [
                {
                  key: 'patients.register.review.maritalStatus',
                  keys: [`patients.register.marital.${body.maritalStatus}`],
                },
              ]
            : []),
          { key: 'patients.register.review.occupation', value: body.occupation },
        ],
      },
      {
        id: 'contact',
        step: 'contact',
        titleKey: 'patients.register.steps.contact',
        rows: [
          { key: 'patients.fields.mobile', value: body.mobile || '—', ltr: true },
          {
            key: 'patients.register.contact.emergency',
            value: body.emergencyContacts.map((c) => c.name).join('، '),
          },
        ],
      },
      {
        id: 'address',
        step: 'contact',
        titleKey: 'patients.register.review.address',
        rows: [
          {
            key: 'patients.register.contact.governorate',
            value: name(GOVERNORATES, body.address.governorateCode),
          },
          { key: 'patients.register.contact.city', value: body.address.city },
          { key: 'patients.register.contact.address', value: body.address.address },
        ],
      },
    ];
    if (this.store.isMinor()) {
      sections.push({
        id: 'guardians',
        step: 'guardians',
        titleKey: 'patients.register.steps.guardians',
        rows: [],
        groups: body.guardians.map((g, i) => ({
          titleKey: 'patients.register.guardians.guardian',
          titleParams: { n: i + 1 },
          rows: [
            { key: 'patients.fields.nameAr', value: g.nameAr || '—' },
            { key: 'patients.register.personal.nameEn', value: g.nameEn, ltr: true },
            {
              key: 'patients.register.guardians.relationship',
              ...(g.relationship
                ? { keys: [`patients.register.relationship.${g.relationship}`] }
                : { value: '—' }),
            },
            ...(g.relationship === 'OTHER'
              ? [
                  {
                    key: 'patients.register.review.relationshipNote',
                    value: g.relationshipNote,
                  },
                ]
              : []),
            { key: 'patients.fields.mobile', value: g.mobile || '—', ltr: true },
            {
              key:
                g.idType === 'PASSPORT'
                  ? 'patients.fields.passportNumber'
                  : 'patients.fields.nationalId',
              value: maskId(g.idNumber),
              ltr: true,
            },
            {
              key: 'patients.register.review.primary',
              keys: [g.primary ? 'patients.register.review.yes' : 'patients.register.review.no'],
            },
          ],
        })),
      });
    }
    sections.push(
      {
        id: 'coverage',
        step: 'coverage',
        titleKey: 'patients.register.steps.coverage',
        rows: [
          {
            key: 'patients.register.steps.coverage',
            ...(body.coverages.length
              ? {
                  value: body.coverages
                    .map((c) => `${this.store.payerName(c.payerId, ar) ?? '—'} · ${c.memberNo}`)
                    .join(ar ? '، ' : ', '),
                }
              : { keys: ['patients.register.coverage.selfPay'] }),
          },
        ],
      },
      {
        id: 'consent',
        step: 'consent',
        titleKey: 'patients.register.steps.consent',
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
