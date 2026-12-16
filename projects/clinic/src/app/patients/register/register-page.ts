import { CdkStep } from '@angular/cdk/stepper';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ClgAlert,
  ClgButton,
  ClgDialogService,
  ClgPageHeader,
  ClgStepper,
  FormErrorsService,
  ToastService,
  problemDetailsOf,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { concatMap, finalize, from, toArray } from 'rxjs';

import { AdminErrors } from '../../admin/admin-errors';
import { PatientsApi } from '../patients-api';
import { DuplicateCard, DuplicateState } from './duplicate-card';
import { ReasonDialog, ReasonDialogData } from './reason-dialog';
import { RegisterHandoff } from './register-handoff';
import {
  DuplicateProblem,
  ExistingChild,
  PossibleSameChildProblem,
  RegisterRequest,
  RegistrationResult,
} from './register.models';
import { RegisterStepKey, RegisterStore } from './register.store';
import { StepConsent } from './step-consent';
import { StepContact } from './step-contact';
import { StepCoverage } from './step-coverage';
import { StepGuardians } from './step-guardians';
import { StepIdentity } from './step-identity';
import { StepPersonal } from './step-personal';
import { StepReview } from './step-review';

interface Step {
  validate(): boolean;
}

/** Registering-center answers shown as a banner, in the active language (errors.<code>). */
const CENTER_CODES = new Set([
  'patient.center-unknown',
  'patient.center-inactive',
  'patient.center-forbidden',
  'common.center-not-allowed',
]);

/**
 * Register patient (LLD-PAT-01 §4.1, §4.2, §4.4): Identity → Personal → Contact → Guardians (minor
 * only) → Coverage → Consent → Review → Register, one POST /api/v1/patients. Opened as
 * /patients/{id}/register it completes that Provisional patient (same record; name, mobile and
 * center prefilled when coming from the search). 409 answers open the duplicate card; center
 * errors show as a clear message. The draft lives in this page only (RegisterStore).
 */
@Component({
  selector: 'app-register-page',
  imports: [
    CdkStep,
    ClgAlert,
    ClgButton,
    ClgPageHeader,
    ClgStepper,
    DuplicateCard,
    NgTemplateOutlet,
    RouterLink,
    StepConsent,
    StepContact,
    StepCoverage,
    StepGuardians,
    StepIdentity,
    StepPersonal,
    StepReview,
    TranslocoPipe,
  ],
  providers: [RegisterStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header
        eyebrowKey="patients.eyebrow"
        [titleKey]="
          store.provisionalId() ? 'patients.register.completeTitle' : 'patients.register.title'
        "
      >
        <a clgButton clgPageHeaderActions variant="secondary" routerLink="/patients">
          {{ 'patients.detail.back' | transloco }}
        </a>
      </clg-page-header>

      @if (prefillMissing()) {
        <clg-alert tone="warning" data-testid="prefill-missing">
          {{ 'patients.register.prefillMissing' | transloco }}
        </clg-alert>
      }

      <clg-stepper [linear]="true">
        <cdk-step
          [label]="'patients.register.steps.identity' | transloco"
          [stepControl]="store.identity"
        >
          <app-step-identity #identity />
          <ng-container *ngTemplateOutlet="actions; context: { step: identity }" />
        </cdk-step>
        <cdk-step
          [label]="'patients.register.steps.personal' | transloco"
          [stepControl]="store.personal"
        >
          <app-step-personal #personal />
          <ng-container *ngTemplateOutlet="actions; context: { step: personal }" />
        </cdk-step>
        <cdk-step
          [label]="'patients.register.steps.contact' | transloco"
          [stepControl]="store.contact"
        >
          <app-step-contact #contact />
          <ng-container *ngTemplateOutlet="actions; context: { step: contact }" />
        </cdk-step>
        @if (store.isMinor()) {
          <cdk-step
            [label]="'patients.register.steps.guardians' | transloco"
            [stepControl]="store.guardians"
          >
            <app-step-guardians #guardians />
            <ng-container *ngTemplateOutlet="actions; context: { step: guardians }" />
          </cdk-step>
        }
        <cdk-step
          [label]="'patients.register.steps.coverage' | transloco"
          [stepControl]="store.coverage"
        >
          <app-step-coverage #coverage />
          <ng-container *ngTemplateOutlet="actions; context: { step: coverage }" />
        </cdk-step>
        <cdk-step
          [label]="'patients.register.steps.consent' | transloco"
          [stepControl]="store.consent"
        >
          <app-step-consent #consent />
          <ng-container *ngTemplateOutlet="actions; context: { step: consent }" />
        </cdk-step>
        <cdk-step [label]="'patients.register.steps.review' | transloco">
          <!-- A duplicate answer comes first, above the summary, so it is seen. -->
          @if (duplicate(); as state) {
            <div class="mb-6">
              <app-duplicate-card
                [state]="state"
                [fromProvisional]="!!store.provisionalId()"
                [busy]="submitting()"
                (open)="openExisting($event)"
                (linkToExisting)="linkToExisting($event)"
                (reactivate)="reactivate($event)"
                (sameChild)="sameChild($event)"
                (differentChild)="differentChild()"
                (dismiss)="duplicate.set(null)"
              />
            </div>
          }
          <app-step-review (edit)="goTo($event)" />
          @if (centerCode(); as code) {
            <clg-alert class="mt-4" data-testid="center-error">
              {{ 'errors.' + code | transloco }}
            </clg-alert>
          }
          @if (!duplicate()) {
            <div
              class="sticky bottom-0 z-10 mt-6 flex flex-wrap items-center gap-2 border-t border-ink-200 bg-paper py-4"
            >
              <a clgButton variant="ghost" routerLink="/patients">
                {{ 'admin.actions.cancel' | transloco }}
              </a>
              <button type="button" clgButton class="ms-auto" (click)="stepper().previous()">
                {{ 'patients.register.back' | transloco }}
              </button>
              <button
                type="button"
                clgButton
                variant="primary"
                data-testid="register"
                [disabled]="submitting()"
                (click)="register()"
              >
                {{
                  (submitting() ? 'patients.register.registering' : 'patients.register.register')
                    | transloco
                }}
              </button>
            </div>
          }
        </cdk-step>
      </clg-stepper>
    </section>

    <ng-template #actions let-step="step">
      <!-- Stays in view at the bottom of a long step. -->
      <div
        class="sticky bottom-0 z-10 mt-6 flex flex-wrap items-center gap-2 border-t border-ink-200 bg-paper py-4"
      >
        <a clgButton variant="ghost" routerLink="/patients">
          {{ 'admin.actions.cancel' | transloco }}
        </a>
        @if (stepper().selectedIndex > 0) {
          <button
            type="button"
            clgButton
            class="ms-auto"
            data-testid="back"
            (click)="stepper().previous()"
          >
            {{ 'patients.register.back' | transloco }}
          </button>
        }
        <button
          type="button"
          clgButton
          variant="primary"
          data-testid="next"
          [class.ms-auto]="stepper().selectedIndex === 0"
          (click)="next(step)"
        >
          {{ 'patients.register.next' | transloco }}
        </button>
      </div>
    </ng-template>
  `,
})
export class RegisterPage {
  protected readonly store = inject(RegisterStore);
  private readonly api = inject(PatientsApi);
  private readonly router = inject(Router);
  private readonly handoff = inject(RegisterHandoff);
  private readonly errors = inject(AdminErrors);
  private readonly formErrors = inject(FormErrorsService);
  private readonly toasts = inject(ToastService);
  private readonly dialogs = inject(ClgDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly stepper = viewChild.required(ClgStepper);
  protected readonly submitting = signal(false);
  protected readonly duplicate = signal<DuplicateState | null>(null);
  /** errors.<code> of a registering-center refusal (422 center-unknown / center-inactive). */
  protected readonly centerCode = signal<string | null>(null);
  /** Opened for a Provisional without the search's prefill (e.g. after a reload). */
  protected readonly prefillMissing = signal(false);

  constructor() {
    this.formErrors.clear();
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id');
    if (id) {
      this.store.provisionalId.set(id);
      const prefill = this.handoff.takePrefill(id);
      if (prefill) {
        this.store.prefill(prefill);
      } else {
        this.prefillMissing.set(true);
      }
    }
  }

  protected next(step: Step): void {
    if (step.validate()) {
      this.stepper().next();
    }
  }

  goTo(step: RegisterStepKey): void {
    const index = this.store.steps().indexOf(step);
    if (index < 0) {
      return;
    }
    // The linear stepper only moves past steps it saw; their controls still have to be valid.
    this.stepper().steps.forEach((s, i) => (s.interacted ||= i < index));
    this.stepper().selectedIndex = index;
  }

  /** Checks every step (back to the first invalid one), then sends. */
  register(extra: Pick<RegisterRequest, 'linkToExisting' | 'differentChild'> = {}): void {
    for (const step of this.store.steps()) {
      if (!this.store.validate(step)) {
        this.goTo(step);
        return;
      }
    }
    this.submit(this.store.toRequest(extra));
  }

  protected linkToExisting(existingPatientId: string): void {
    this.submit(this.store.toRequest({ linkToExisting: existingPatientId }));
  }

  /** D-4 escape: a different child with the same name and DOB; the reason is audited. */
  protected differentChild(): void {
    this.askReason({
      titleKey: 'patients.register.sameChild.reasonTitle',
      introKey: 'patients.register.sameChild.reasonIntro',
      labelKey: 'patients.register.sameChild.reason',
      saveKey: 'patients.register.register',
    }).subscribe((reason) => {
      if (reason) {
        this.submit(this.store.toRequest({ differentChild: { reason } }));
      }
    });
  }

  /** Same child: the new guardian(s) are added to the existing child; no new record. */
  protected sameChild(child: ExistingChild): void {
    const guardians = this.store.guardians
      .getRawValue()
      .map((g, i) => ({ ...this.store.guardianInput(g, i), primary: false }));
    this.submitting.set(true);
    from(guardians)
      .pipe(
        concatMap((g) => this.api.addGuardian(child.patientId, g)),
        toArray(),
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toasts.success('patients.register.sameChild.added');
          this.openExisting(child.mrn);
        },
        error: (error: unknown) => this.errors.handle(error),
      });
  }

  protected reactivate(problem: DuplicateProblem): void {
    this.askReason({
      titleKey: 'patients.register.reactivate.title',
      introKey: 'patients.register.reactivate.intro',
      labelKey: 'patients.register.reactivate.note',
      saveKey: 'patients.register.duplicate.reactivate',
    }).subscribe((note) => {
      if (!note) {
        return;
      }
      this.submitting.set(true);
      this.api
        .reactivate(problem.existingPatientId, note)
        .pipe(
          finalize(() => this.submitting.set(false)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: () => {
            this.toasts.success('patients.register.reactivate.done');
            this.openExisting(problem.existingMrn ?? null);
          },
          error: (error: unknown) => this.errors.handle(error),
        });
    });
  }

  /** Back to the patients search, showing the existing patient by MRN (no data in the URL). */
  protected openExisting(mrn: string | null): void {
    if (mrn) {
      this.handoff.giveSearch({ mrn });
    }
    void this.router.navigate(['/patients']);
  }

  private askReason(data: ReasonDialogData) {
    return this.dialogs.open<string, ReasonDialogData>(ReasonDialog, { data }).closed;
  }

  private submit(body: RegisterRequest): void {
    if (this.submitting()) {
      return;
    }
    this.submitting.set(true);
    this.centerCode.set(null);
    this.formErrors.clear();
    this.api
      .register(body)
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (response) => this.registered(response),
        error: (error: unknown) => this.failed(error),
      });
  }

  private registered(response: HttpResponse<RegistrationResult>): void {
    const result = response.body;
    if (result?.linkedProvisionalPatientId) {
      this.toasts.success('patients.register.linked');
    } else {
      this.toasts.show({
        kind: 'success',
        text: this.transloco.translate('patients.register.registered', { mrn: result?.mrn ?? '' }),
      });
    }
    this.duplicate.set(null);
    this.openExisting(result?.mrn ?? null);
  }

  private failed(error: unknown): void {
    if (error instanceof HttpErrorResponse) {
      const problem = problemDetailsOf(error);
      const body = (error.error ?? {}) as Partial<DuplicateProblem & PossibleSameChildProblem>;
      if (error.status === 409 && problem.code === 'patient.duplicate' && body.existingPatientId) {
        this.duplicate.set({ kind: 'duplicate', problem: body as DuplicateProblem });
        return;
      }
      if (error.status === 409 && problem.code === 'patient.possible-same-child') {
        this.duplicate.set({ kind: 'possible-same-child', children: body.existingChildren ?? [] });
        return;
      }
      if ((error.status === 422 || error.status === 403) && CENTER_CODES.has(problem.code ?? '')) {
        this.centerCode.set(problem.code!);
        return;
      }
      if (error.status === 400 && problem.errors?.length) {
        // The interceptor put the messages on the fields; show the first step that has one.
        const step = problem.errors
          .map((e) => this.store.stepOf(e.field))
          .find((s): s is RegisterStepKey => s !== null);
        if (step) {
          this.goTo(step);
        }
        return;
      }
    }
    this.errors.handle(error);
  }
}
