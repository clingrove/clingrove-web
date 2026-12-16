import { CdkStep } from '@angular/cdk/stepper';
import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import {
  ClgButton,
  ClgPageHeader,
  ClgStepper,
  FormErrorsService,
  NETWORK_ERROR_KEY,
  SERVER_ERROR_KEY,
  ToastService,
  errorKey,
  problemMessage,
} from '@clingrove/ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { finalize } from 'rxjs';

import { OrganizationsApi } from '../organizations-api';
import { OrganizationWizardStore } from './organization-wizard.store';
import { wizardError } from './server-errors';
import { StepCenters } from './step-centers';
import { StepOrgAdmin } from './step-org-admin';
import { StepOrganization } from './step-organization';
import { StepReview } from './step-review';
import { StepSpecialties } from './step-specialties';

interface WizardStep {
  validate(): boolean;
}

/**
 * New organization wizard (LLD-TA-01 §14.1): 1 Organization · 2 Specialties · 3 Centers ·
 * 4 Org Admin · Review → Create. One POST creates everything; server errors are taken back to
 * the step and field they belong to.
 */
@Component({
  selector: 'app-organization-wizard',
  imports: [
    CdkStep,
    ClgButton,
    ClgPageHeader,
    NgTemplateOutlet,
    ClgStepper,
    RouterLink,
    StepCenters,
    StepOrgAdmin,
    StepOrganization,
    StepReview,
    StepSpecialties,
    TranslocoPipe,
  ],
  providers: [OrganizationWizardStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      <clg-page-header
        eyebrowKey="organizations.wizard.productLabel"
        titleKey="organizations.wizard.title"
      >
        <a clgButton clgPageHeaderActions variant="secondary" routerLink="/organizations">
          <svg
            class="size-4 shrink-0 rtl:rotate-180"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
              clip-rule="evenodd"
            />
          </svg>
          {{ 'organizations.wizard.cancel' | transloco }}
        </a>
      </clg-page-header>

      <clg-stepper [linear]="true">
        <cdk-step
          [label]="'organizations.wizard.steps.organization' | transloco"
          [stepControl]="store.organization"
        >
          <app-step-organization #organization />
          <ng-container *ngTemplateOutlet="actions; context: { step: organization }" />
        </cdk-step>
        <cdk-step
          [label]="'organizations.wizard.steps.specialties' | transloco"
          [stepControl]="store.specialties"
        >
          <app-step-specialties #specialties />
          <ng-container *ngTemplateOutlet="actions; context: { step: specialties }" />
        </cdk-step>
        <cdk-step
          [label]="'organizations.wizard.steps.centers' | transloco"
          [stepControl]="store.centers"
        >
          <app-step-centers #centers />
          <ng-container *ngTemplateOutlet="actions; context: { step: centers }" />
        </cdk-step>
        <cdk-step
          [label]="'organizations.wizard.steps.orgAdmin' | transloco"
          [stepControl]="store.orgAdmin"
        >
          <app-step-org-admin #orgAdmin />
          <ng-container *ngTemplateOutlet="actions; context: { step: orgAdmin }" />
        </cdk-step>
        <cdk-step [label]="'organizations.wizard.steps.review' | transloco">
          <app-step-review />
          <div
            class="sticky bottom-0 z-10 mt-6 flex flex-wrap items-center gap-2 border-t border-ink-200 bg-paper py-4"
          >
            <button type="button" clgButton (click)="stepper().previous()">
              {{ 'organizations.wizard.back' | transloco }}
            </button>
            <button
              type="button"
              clgButton
              class="ms-auto"
              variant="accent"
              data-testid="create"
              [disabled]="submitting()"
              (click)="create()"
            >
              {{
                (submitting() ? 'organizations.wizard.creating' : 'organizations.wizard.create')
                  | transloco
              }}
            </button>
          </div>
        </cdk-step>
      </clg-stepper>
    </section>

    <ng-template #actions let-step="step">
      <div
        class="sticky bottom-0 z-10 mt-6 flex flex-wrap items-center gap-2 border-t border-ink-200 bg-paper py-4"
      >
        @if (stepper().selectedIndex > 0) {
          <button type="button" clgButton (click)="stepper().previous()">
            {{ 'organizations.wizard.back' | transloco }}
          </button>
        }
        <button
          type="button"
          clgButton
          class="ms-auto"
          variant="primary"
          data-testid="next"
          (click)="next(step)"
        >
          {{ 'organizations.wizard.next' | transloco }}
        </button>
      </div>
    </ng-template>
  `,
})
export class OrganizationWizard {
  protected readonly store = inject(OrganizationWizardStore);
  private readonly api = inject(OrganizationsApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly formErrors = inject(FormErrorsService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly stepper = viewChild.required(ClgStepper);
  protected readonly submitting = signal(false);

  constructor() {
    this.formErrors.clear();
    this.api
      .specialtyCatalog()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.store.catalog.set(items));
    this.api
      .governorates()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.store.governorates.set(items));
  }

  /** Asks before the tab is closed or reloaded with unsaved data. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.store.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  /** For the leave guard. */
  hasUnsavedChanges(): boolean {
    return this.store.hasUnsavedChanges();
  }

  protected next(step: WizardStep): void {
    if (step.validate()) {
      this.stepper().next();
    }
  }

  protected create(): void {
    if (this.submitting()) {
      return;
    }
    this.submitting.set(true);
    this.api
      .create(this.store.toRequest(), this.store.idempotencyKey())
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ orgId }) => {
          this.store.createdOrgId.set(orgId);
          this.toasts.show({ kind: 'success', messageKey: 'organizations.wizard.created' });
          void this.router.navigate(['/organizations', orgId]);
        },
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse) {
            this.showError(error);
          }
        },
      });
  }

  /** Field errors go back to their step and field; the rest becomes a toast. */
  private showError(error: HttpErrorResponse): void {
    const mapped = wizardError(error);
    const { problem } = mapped;
    if (error.status === 0) {
      this.toasts.error({ messageKey: NETWORK_ERROR_KEY });
      return;
    }
    if (error.status >= 500) {
      this.toasts.error({ messageKey: SERVER_ERROR_KEY, correlationId: problem.correlationId });
      return;
    }
    if (!mapped.retryable) {
      // Rejected for good: the server keeps this answer under the key, so the next try needs
      // a new one (same key + changed body would be common.idempotency-conflict).
      this.store.renewIdempotencyKey();
    }
    if (mapped.step !== null) {
      this.formErrors.set(
        mapped.fields.map((field) => ({
          field: field.field,
          code: field.code,
          message: this.message(field.code, field.message ?? problemMessage(problem)),
        })),
      );
      this.stepper().selectedIndex = mapped.step;
      return;
    }
    this.toasts.error({
      text: this.message(problem.code, problemMessage(problem)),
      correlationId: problem.correlationId,
    });
  }

  /** `errors.<code>` in the active language when we have it, else the server's own text. */
  private message(code: string | undefined, fallback: string | undefined): string {
    if (code) {
      const key = errorKey(code);
      const text = this.transloco.translate(key);
      if (text && text !== key) {
        return text;
      }
    }
    return fallback ?? code ?? this.transloco.translate(SERVER_ERROR_KEY);
  }
}
