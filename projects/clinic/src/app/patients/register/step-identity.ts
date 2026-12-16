import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgAlert,
  ClgBadge,
  ClgButton,
  ClgControlErrorPipe,
  ClgInput,
  ClgSectionCard,
  ClgSelect,
  ClgSelectOption,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { IdCardFields } from '../../scan/scan-api';
import { NATIONALITIES } from './reference';
import { IDENTITY_CHOICES } from './register.models';
import { RegisterStore } from './register.store';
import { ScanMark } from './scan-mark';
import { ScanPairing } from './scan-pairing';

/**
 * Step 1 — Identity: registering center, ID type (National ID / passport / child without ID),
 * the number and card expiry. "Scan ID" (LLD-PAT-01 §4.3) shows the pairing QR for the
 * receptionist's phone; the fields read from the card fill the form, and those read with low
 * confidence are highlighted.
 */
@Component({
  selector: 'app-step-identity',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgButton,
    ClgControlErrorPipe,
    ClgInput,
    ClgSelect,
    ScanMark,
    ScanPairing,
    ClgAlert,
    ClgBadge,
    ClgSectionCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = store.identity.controls;
    <clg-section-card titleKey="patients.register.steps.identity">
      <form
        class="flex flex-col gap-4"
        novalidate
        autocomplete="off"
        [formGroup]="store.identity"
        (submit)="$event.preventDefault()"
      >
        @if (centerOptions().length === 0) {
          <clg-alert tone="warning" data-testid="no-centers">
            {{ 'patients.provisional.noCenters' | transloco }}
          </clg-alert>
        } @else if (centerOptions().length > 1) {
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <clg-select
              labelKey="patients.fields.center"
              placeholderKey="patients.provisional.chooseCenter"
              field="centerId"
              data-testid="center-select"
              [options]="centerOptions()"
              [formControl]="f.centerId"
              [error]="f.centerId | clgControlError"
            />
          </div>
        }

        <div class="flex flex-wrap items-end gap-3">
          <clg-select
            class="w-full max-w-md"
            labelKey="patients.register.identity.type"
            field="identity.kind"
            data-testid="identity-choice"
            [options]="choiceOptions"
            [formControl]="f.choice"
          />
          <button
            clgButton
            type="button"
            data-testid="scan-id"
            [disabled]="scanning()"
            (click)="scanning.set(true)"
          >
            {{ 'patients.register.identity.scan' | transloco }}
          </button>
        </div>

        @if (scanning()) {
          <app-scan-pairing (completed)="onScanned($event)" (closed)="scanning.set(false)" />
        }
        @if (store.scanned()) {
          <clg-alert tone="success" data-testid="scan-filled">
            {{ 'patients.register.scan.completed' | transloco }}
            @if (lowLabels().length) {
              <span class="block" data-testid="scan-low">
                {{ 'patients.register.scan.check' | transloco }} {{ lowLabels().join('، ') }}
              </span>
            }
          </clg-alert>
        }
        @if (store.cardExpired()) {
          <!-- Appears while typing: the wrapper announces it. -->
          <div role="alert">
            <clg-alert tone="warning" data-testid="card-expired">
              {{ 'patients.register.scan.cardExpired' | transloco }}
            </clg-alert>
          </div>
        }

        @switch (store.choice()) {
          @case ('NATIONAL_ID') {
            <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <clg-input
                appScanMark="nationalId"
                labelKey="patients.fields.nationalId"
                field="identity.number"
                dir="ltr"
                inputmode="numeric"
                [formControl]="f.nationalId"
                [error]="f.nationalId | clgControlError"
              />
              <clg-input
                appScanMark="cardExpiry"
                type="date"
                labelKey="patients.register.identity.cardExpiry"
                field="identity.cardExpiry"
                [formControl]="f.cardExpiry"
              />
            </div>
            @if (store.fromNationalId(); as facts) {
              <p
                class="flex flex-wrap items-center gap-2 text-sm text-ink-700"
                data-testid="nid-facts"
              >
                <span>{{ 'patients.register.identity.derived' | transloco }}</span>
                <span
                  class="rounded-full bg-ink-100 px-2.5 py-0.5 font-medium text-ink-900"
                  dir="ltr"
                  >{{ facts.dateOfBirth }}</span
                >
                <span class="rounded-full bg-ink-100 px-2.5 py-0.5 font-medium text-ink-900">{{
                  'patients.register.gender.' + facts.gender | transloco
                }}</span>
                @if (store.isMinor()) {
                  <clg-badge tone="warning">{{
                    'patients.register.identity.minor' | transloco
                  }}</clg-badge>
                }
              </p>
            }
          }
          @case ('PASSPORT') {
            <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <clg-input
                labelKey="patients.fields.passportNumber"
                field="identity.number"
                dir="ltr"
                [formControl]="f.passportNumber"
                [error]="f.passportNumber | clgControlError"
              />
              <clg-select
                labelKey="patients.register.identity.nationality"
                placeholderKey="patients.register.choose"
                field="nationality"
                [options]="nationalityOptions()"
                [formControl]="f.nationality"
                [error]="f.nationality | clgControlError"
              />
              <clg-input
                type="date"
                labelKey="patients.register.identity.passportExpiry"
                field="identity.cardExpiry"
                [formControl]="f.cardExpiry"
              />
            </div>
          }
          @case ('NO_ID_MINOR') {
            <p class="text-sm text-ink-600" data-testid="no-id-hint">
              {{ 'patients.register.identity.noIdHint' | transloco }}
            </p>
            <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <clg-select
                labelKey="patients.register.identity.nationality"
                field="nationality"
                [options]="nationalityOptions()"
                [formControl]="f.nationality"
                [error]="f.nationality | clgControlError"
              />
            </div>
          }
        }
      </form>
    </clg-section-card>
  `,
})
export class StepIdentity {
  protected readonly store = inject(RegisterStore);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  /** The pairing QR is shown. */
  protected readonly scanning = signal(false);

  /** Labels of the low-confidence fields, in the reader's language. */
  protected readonly lowLabels = computed(() => {
    this.language.language();
    return [...this.store.lowConfidence()].map((key) =>
      this.transloco.translate(`patients.register.scan.fields.${key}`),
    );
  });

  protected onScanned(fields: IdCardFields): void {
    this.scanning.set(false);
    this.store.applyScan(fields);
  }

  protected readonly choiceOptions: readonly ClgSelectOption[] = IDENTITY_CHOICES.map((c) => ({
    value: c,
    labelKey: `patients.register.identity.choices.${c}`,
  }));

  protected readonly nationalityOptions = computed<ClgSelectOption[]>(() => {
    const ar = this.language.language() === 'ar';
    return [...NATIONALITIES]
      .map((n) => ({ value: n.code, label: ar ? n.nameAr : n.nameEn }))
      .sort((a, b) => a.label.localeCompare(b.label, ar ? 'ar' : 'en'));
  });

  protected readonly centerOptions = computed<ClgSelectOption[]>(() => {
    const lang = this.language.language();
    return this.auth.centerIds().map((id, index) => ({
      value: id,
      label: this.transloco.translate(
        'patients.provisional.centerOption',
        { n: index + 1, id: id.replace(/-/g, '').slice(-6) },
        lang,
      ),
    }));
  });

  validate(): boolean {
    return this.store.validate('identity') && this.centerOptions().length > 0;
  }
}
