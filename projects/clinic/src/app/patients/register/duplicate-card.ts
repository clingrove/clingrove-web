import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { ClgBadge, ClgBadgeTone, ClgButton } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { PatientStatus } from '../patients.models';
import { DuplicateProblem, ExistingChild } from './register.models';

/** The two 409 answers of POST /api/v1/patients the desk acts on (LLD-PAT-01 §4.4, §6.2). */
export type DuplicateState =
  | { kind: 'duplicate'; problem: DuplicateProblem }
  | { kind: 'possible-same-child'; children: ExistingChild[] };

const TONES: Readonly<Record<PatientStatus, ClgBadgeTone>> = {
  PROVISIONAL: 'warning',
  REGISTERED: 'success',
  INACTIVE: 'neutral',
};

/**
 * Duplicate card. ID / passport match: the existing patient + Open (Reactivate when Inactive;
 * for a Provisional, "Move the booking" links it). Possible same child: the existing children
 * with their guardians + "Same child – add guardian" / "Different child – register" (reason).
 */
@Component({
  selector: 'app-duplicate-card',
  imports: [TranslocoPipe, ClgBadge, ClgButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = state();
    <section
      class="overflow-hidden rounded-lg border border-gold-300 bg-surface shadow-sm"
      data-testid="duplicate-card"
    >
      <!-- Only the message is announced, not the buttons. -->
      <div
        class="flex items-start gap-3 border-b border-gold-200 bg-gold-50 px-4 py-3 md:px-6"
        role="alert"
      >
        <svg
          class="mt-0.5 size-5 shrink-0 text-gold-700"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fill-rule="evenodd"
            d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
            clip-rule="evenodd"
          />
        </svg>
        <div class="flex flex-col gap-1">
          <h3
            #heading
            class="scroll-mt-28 text-lg leading-snug text-ink-900 focus:outline-none"
            tabindex="-1"
            data-testid="duplicate-title"
          >
            {{
              (s.kind === 'duplicate'
                ? 'patients.register.duplicate.title'
                : 'patients.register.sameChild.title'
              ) | transloco
            }}
          </h3>
          <p class="text-sm text-ink-700">
            {{
              (s.kind === 'duplicate'
                ? 'patients.register.duplicate.intro'
                : 'patients.register.sameChild.intro'
              ) | transloco
            }}
          </p>
        </div>
      </div>

      <div class="flex flex-col gap-4 p-4 md:p-6">
        @if (s.kind === 'duplicate') {
          <dl class="flex flex-wrap items-center gap-x-8 gap-y-3" data-testid="existing-patient">
            <div class="flex flex-col gap-0.5">
              <dt class="text-sm text-ink-600">{{ 'patients.columns.mrn' | transloco }}</dt>
              <dd dir="ltr" class="text-lg font-semibold text-ink-900 tabular-nums">
                {{ s.problem.existingMrn ?? '—' }}
              </dd>
            </div>
            <div class="flex flex-col gap-1">
              <dt class="text-sm text-ink-600">{{ 'patients.columns.status' | transloco }}</dt>
              <dd>
                <clg-badge [tone]="tone(s.problem.existingStatus)">
                  {{ 'patients.status.' + s.problem.existingStatus | transloco }}
                </clg-badge>
              </dd>
            </div>
          </dl>
        } @else {
          @for (child of s.children; track child.patientId) {
            <article
              class="flex flex-col gap-3 rounded-md border border-ink-200 p-4"
              data-testid="existing-child"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="flex flex-col gap-1">
                  <span class="font-semibold text-ink-900">{{
                    name(child.fullNameAr, child.fullNameEn)
                  }}</span>
                  <span class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-600">
                    <span dir="ltr">{{ child.dateOfBirth }}</span>
                    <span aria-hidden="true">·</span>
                    <span dir="ltr" class="tabular-nums">{{ child.mrn ?? '—' }}</span>
                    <clg-badge [tone]="tone(child.status)">
                      {{ 'patients.status.' + child.status | transloco }}
                    </clg-badge>
                  </span>
                </div>
                <button
                  clgButton
                  variant="primary"
                  type="button"
                  data-testid="same-child"
                  [disabled]="busy()"
                  (click)="sameChild.emit(child)"
                >
                  {{ 'patients.register.sameChild.same' | transloco }}
                </button>
              </div>
              <ul
                class="flex flex-col divide-y divide-ink-100 border-t border-ink-100 text-sm"
                data-testid="child-guardians"
              >
                @for (g of child.guardians; track g.guardianId) {
                  <li
                    class="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] items-baseline gap-3 py-2"
                  >
                    <span class="text-ink-600">{{
                      'patients.register.relationship.' + g.relationship | transloco
                    }}</span>
                    <span class="font-medium text-ink-900">{{
                      name(g.fullNameAr, g.fullNameEn)
                    }}</span>
                    <span dir="ltr" class="text-ink-700 tabular-nums">{{ g.mobile }}</span>
                  </li>
                }
              </ul>
            </article>
          }
        }
      </div>

      <div class="flex flex-wrap items-center gap-2 border-t border-ink-200 px-4 py-3 md:px-6">
        <button
          clgButton
          variant="ghost"
          type="button"
          data-testid="back-to-form"
          (click)="dismiss.emit()"
        >
          {{ 'patients.register.duplicate.back' | transloco }}
        </button>
        <div class="ms-auto flex flex-wrap items-center gap-2">
          @if (s.kind === 'duplicate') {
            @if (s.problem.existingStatus === 'INACTIVE') {
              <button
                clgButton
                type="button"
                data-testid="reactivate"
                [disabled]="busy()"
                (click)="reactivate.emit(s.problem)"
              >
                {{ 'patients.register.duplicate.reactivate' | transloco }}
              </button>
            }
            <button
              clgButton
              [variant]="fromProvisional() ? 'secondary' : 'primary'"
              type="button"
              data-testid="open-existing"
              [disabled]="busy()"
              (click)="open.emit(s.problem.existingMrn ?? null)"
            >
              {{ 'patients.register.duplicate.open' | transloco }}
            </button>
            @if (fromProvisional()) {
              <button
                clgButton
                variant="primary"
                type="button"
                data-testid="link-existing"
                [disabled]="busy()"
                (click)="linkToExisting.emit(s.problem.existingPatientId)"
              >
                {{ 'patients.register.duplicate.link' | transloco }}
              </button>
            }
          } @else {
            <button
              clgButton
              type="button"
              data-testid="different-child"
              [disabled]="busy()"
              (click)="differentChild.emit()"
            >
              {{ 'patients.register.sameChild.different' | transloco }}
            </button>
          }
        </div>
      </div>
    </section>
  `,
})
export class DuplicateCard {
  private readonly language = inject(LanguageService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  readonly state = input.required<DuplicateState>();
  readonly fromProvisional = input(false);
  readonly busy = input(false);

  readonly open = output<string | null>();
  readonly linkToExisting = output<string>();
  readonly reactivate = output<DuplicateProblem>();
  readonly sameChild = output<ExistingChild>();
  readonly differentChild = output<void>();
  readonly dismiss = output<void>();

  constructor() {
    // Register (which was focused) is gone once the card shows, and the card may be above the
    // scrolled view: bring its title into view and move focus to it.
    afterNextRender(() => {
      const heading = this.heading().nativeElement;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  }

  protected tone(status: PatientStatus): ClgBadgeTone {
    return TONES[status] ?? 'neutral';
  }

  protected name(ar: string | null, en: string | null): string {
    return (this.language.language() === 'ar' ? (ar ?? en) : (en ?? ar)) ?? '';
  }
}
