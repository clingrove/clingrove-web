import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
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
      class="flex flex-col gap-4 rounded-lg border-s-4 border-gold-500 bg-gold-50 p-4 shadow-sm md:p-6"
      role="alert"
      data-testid="duplicate-card"
    >
      @if (s.kind === 'duplicate') {
        <h3 class="text-lg leading-snug text-ink-900">
          {{ 'patients.register.duplicate.title' | transloco }}
        </h3>
        <p class="text-sm text-ink-700">{{ 'patients.register.duplicate.intro' | transloco }}</p>
        <div class="flex flex-wrap items-center gap-3 text-sm" data-testid="existing-patient">
          <span>{{ 'patients.columns.mrn' | transloco }}:</span>
          <span dir="ltr" class="font-mono">{{ s.problem.existingMrn ?? '—' }}</span>
          <clg-badge [tone]="tone(s.problem.existingStatus)">
            {{ 'patients.status.' + s.problem.existingStatus | transloco }}
          </clg-badge>
        </div>
        <div class="flex flex-wrap gap-2">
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
        </div>
      } @else {
        <h3 class="text-lg leading-snug text-ink-900">
          {{ 'patients.register.sameChild.title' | transloco }}
        </h3>
        <p class="text-sm text-ink-700">{{ 'patients.register.sameChild.intro' | transloco }}</p>
        @for (child of s.children; track child.patientId) {
          <article
            class="flex flex-col gap-2 rounded-md border border-ink-200 bg-surface p-3"
            data-testid="existing-child"
          >
            <div class="flex flex-wrap items-center gap-3">
              <span class="font-medium text-ink-900">{{
                name(child.fullNameAr, child.fullNameEn)
              }}</span>
              <span dir="ltr" class="text-sm text-ink-600">{{ child.dateOfBirth }}</span>
              <span dir="ltr" class="font-mono text-sm">{{ child.mrn ?? '—' }}</span>
              <clg-badge [tone]="tone(child.status)">
                {{ 'patients.status.' + child.status | transloco }}
              </clg-badge>
            </div>
            <ul class="text-sm text-ink-700" data-testid="child-guardians">
              @for (g of child.guardians; track g.guardianId) {
                <li>
                  {{ 'patients.register.relationship.' + g.relationship | transloco }}:
                  {{ name(g.fullNameAr, g.fullNameEn) }}
                  <span dir="ltr">{{ g.mobile }}</span>
                </li>
              }
            </ul>
            <div>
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
          </article>
        }
        <div>
          <button
            clgButton
            type="button"
            data-testid="different-child"
            [disabled]="busy()"
            (click)="differentChild.emit()"
          >
            {{ 'patients.register.sameChild.different' | transloco }}
          </button>
        </div>
      }
      <div>
        <button
          clgButton
          variant="ghost"
          type="button"
          data-testid="back-to-form"
          (click)="dismiss.emit()"
        >
          {{ 'patients.register.duplicate.back' | transloco }}
        </button>
      </div>
    </section>
  `,
})
export class DuplicateCard {
  private readonly language = inject(LanguageService);

  readonly state = input.required<DuplicateState>();
  readonly fromProvisional = input(false);
  readonly busy = input(false);

  readonly open = output<string | null>();
  readonly linkToExisting = output<string>();
  readonly reactivate = output<DuplicateProblem>();
  readonly sameChild = output<ExistingChild>();
  readonly differentChild = output<void>();
  readonly dismiss = output<void>();

  protected tone(status: PatientStatus): ClgBadgeTone {
    return TONES[status] ?? 'neutral';
  }

  protected name(ar: string | null, en: string | null): string {
    return (this.language.language() === 'ar' ? (ar ?? en) : (en ?? ar)) ?? '';
  }
}
