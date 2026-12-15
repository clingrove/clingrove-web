import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';
import { merge } from 'rxjs';

import { CreateOrganizationRequest } from '../organizations.models';
import { OrganizationWizardStore } from './organization-wizard.store';

/** Review: read-only summary of the request before Create. */
@Component({
  selector: 'app-step-review',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = request();
    @let o = r.organization;
    <div class="flex flex-col gap-4 text-sm" data-testid="review">
      <section class="rounded-lg border border-ink-200 bg-surface shadow-sm">
        <header
          class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-2.5 md:px-6"
        >
          <h3 class="text-base leading-snug">
            {{ 'organizations.wizard.steps.organization' | transloco }}
          </h3>
        </header>
        <div class="flex flex-col gap-4 p-4 md:p-6">
          <dl class="grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr] sm:gap-y-3">
            <dt class="text-ink-600">{{ 'organizations.fields.legalName' | transloco }}</dt>
            <dd>
              <span class="block">{{ o.legalNameAr }}</span>
              <span class="block text-ink-600" lang="en">{{ o.legalNameEn }}</span>
            </dd>
            <dt class="text-ink-600">
              {{ 'organizations.fields.commercialRegistrationNo' | transloco }}
            </dt>
            <dd>
              <span dir="ltr">{{ o.commercialRegistrationNo }}</span>
            </dd>
            <dt class="text-ink-600">{{ 'organizations.fields.taxRegistrationNo' | transloco }}</dt>
            <dd>
              <span dir="ltr">{{ o.taxRegistrationNo }}</span>
            </dd>
            <dt class="text-ink-600">{{ 'organizations.fields.address' | transloco }}</dt>
            <dd>{{ governorate(o.governorateCode) }} · {{ o.city }} · {{ o.address }}</dd>
            <dt class="text-ink-600">{{ 'organizations.fields.phone' | transloco }}</dt>
            <dd>
              <span dir="ltr">{{ o.phone }}</span>
            </dd>
            <dt class="text-ink-600">{{ 'organizations.fields.email' | transloco }}</dt>
            <dd>
              <span dir="ltr">{{ o.email }}</span>
            </dd>
            <dt class="text-ink-600">
              {{ 'organizations.fields.representativeName' | transloco }}
            </dt>
            <dd>
              <span class="block">{{ o.representative.nameAr }}</span>
              <span class="block text-ink-600" lang="en">{{ o.representative.nameEn }}</span>
            </dd>
            <dt class="text-ink-600">{{ 'organizations.fields.subscriptionPlan' | transloco }}</dt>
            <dd>{{ 'organizations.plan.' + o.subscriptionPlan | transloco }}</dd>
            <dt class="text-ink-600">{{ 'organizations.fields.defaultLocale' | transloco }}</dt>
            <dd>{{ o.defaultLocale === 'ar' ? 'العربية' : 'English' }}</dd>
          </dl>
        </div>
      </section>

      <section class="rounded-lg border border-ink-200 bg-surface shadow-sm">
        <header
          class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-2.5 md:px-6"
        >
          <h3 class="text-base leading-snug">
            {{ 'organizations.wizard.steps.specialties' | transloco }}
          </h3>
        </header>
        <div class="flex flex-col gap-4 p-4 md:p-6">
          <p data-testid="review-specialties">{{ specialtyNames() }}</p>
        </div>
      </section>

      <section class="rounded-lg border border-ink-200 bg-surface shadow-sm">
        <header
          class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-2.5 md:px-6"
        >
          <h3 class="text-base leading-snug">
            {{ 'organizations.wizard.steps.centers' | transloco }}
          </h3>
        </header>
        <div class="flex flex-col gap-4 p-4 md:p-6">
          <ul class="flex flex-col gap-2">
            @for (center of r.centers; track center.ref) {
              <li
                class="flex flex-col gap-1 rounded-md border border-ink-200 bg-ink-50 px-3 py-2"
                data-testid="review-center"
              >
                <p class="font-medium text-ink-900">
                  <span class="block">{{ center.nameAr }}</span>
                  <span class="block text-ink-600" lang="en">{{ center.nameEn }}</span>
                </p>
                <p class="text-ink-600">
                  {{ governorate(center.governorateCode) }} · {{ center.city }} ·
                  <span dir="ltr">{{ center.phone }}</span>
                </p>
                <p class="text-ink-600">{{ namesOf(center.specialties) }}</p>
              </li>
            }
          </ul>
        </div>
      </section>

      <section class="rounded-lg border border-ink-200 bg-surface shadow-sm">
        <header
          class="flex min-h-12 flex-wrap items-center gap-2 rounded-t-lg border-b border-ink-200 bg-ink-50 px-4 py-2.5 md:px-6"
        >
          <h3 class="text-base leading-snug">
            {{ 'organizations.wizard.steps.orgAdmin' | transloco }}
          </h3>
        </header>
        <div class="flex flex-col gap-4 p-4 md:p-6">
          <dl class="grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr] sm:gap-y-3">
            <dt class="text-ink-600">{{ 'organizations.fields.fullName' | transloco }}</dt>
            <dd>
              <span class="block">{{ r.orgAdmin.fullNameAr }}</span>
              <span class="block text-ink-600" lang="en">{{ r.orgAdmin.fullNameEn }}</span>
            </dd>
            <dt class="text-ink-600">{{ 'organizations.fields.loginEmail' | transloco }}</dt>
            <dd>
              <span dir="ltr">{{ r.orgAdmin.email }}</span>
            </dd>
            <dt class="text-ink-600">{{ 'organizations.fields.mobile' | transloco }}</dt>
            <dd>
              <span dir="ltr">{{ r.orgAdmin.mobile }}</span>
            </dd>
            @if (r.orgAdmin.doctor; as doctor) {
              <dt class="text-ink-600">{{ 'organizations.fields.specialty' | transloco }}</dt>
              <dd>{{ namesOf([doctor.specialty]) }}</dd>
              <dt class="text-ink-600">{{ 'organizations.fields.title' | transloco }}</dt>
              <dd>{{ 'organizations.doctorTitle.' + doctor.title | transloco }}</dd>
              <dt class="text-ink-600">{{ 'organizations.fields.nationalId' | transloco }}</dt>
              <dd>
                <span dir="ltr">{{ masked(doctor.nationalId) }}</span>
              </dd>
              <dt class="text-ink-600">{{ 'organizations.fields.syndicateNo' | transloco }}</dt>
              <dd>
                <span dir="ltr">{{ doctor.syndicateNo }}</span>
              </dd>
              <dt class="text-ink-600">{{ 'organizations.fields.doctorCenters' | transloco }}</dt>
              <dd>{{ centerNames(doctor.centers) }}</dd>
            }
          </dl>
        </div>
      </section>
    </div>
  `,
})
export class StepReview {
  private readonly store = inject(OrganizationWizardStore);
  private readonly language = inject(LanguageService);
  private readonly ar = computed(() => this.language.language() === 'ar');

  private separator(): string {
    return this.ar() ? '، ' : ', ';
  }

  /**
   * Ticks on every edit of any step. The review is created with the wizard (projected into the
   * stepper), so under OnPush it must read the forms through a signal to see later steps.
   */
  private readonly formsChanged = toSignal(
    merge(
      this.store.organization.valueChanges,
      this.store.specialties.valueChanges,
      this.store.centers.valueChanges,
      this.store.orgAdmin.valueChanges,
    ),
  );

  protected readonly request = computed<CreateOrganizationRequest>(() => {
    this.formsChanged();
    return this.store.toRequest();
  });

  protected governorate(code: string): string {
    const item = this.store.governorates().find((g) => g.code === code);
    return item ? (this.ar() ? item.nameAr : item.nameEn) : code;
  }

  protected specialtyNames(): string {
    return this.store
      .chosenSpecialties()
      .map((s) => (this.ar() ? s.nameAr : s.nameEn))
      .join(this.separator());
  }

  /** Names of specialties given as request refs (catalog code or custom English name). */
  protected namesOf(refs: readonly string[]): string {
    const byRef = new Map(this.store.chosenSpecialties().map((s) => [s.ref, s]));
    return refs
      .map((ref) => byRef.get(ref))
      .map((s) => (s ? (this.ar() ? s.nameAr : s.nameEn) : ''))
      .join(this.separator());
  }

  protected centerNames(refs: readonly string[]): string {
    const centers = this.store.centers.getRawValue();
    return refs
      .map((ref) => centers.find((c) => c.ref === ref))
      .map((c) => (c ? (this.ar() ? c.nameAr : c.nameEn) : ''))
      .join(this.separator());
  }

  /** Only the last 4 digits of the National ID are shown back. */
  protected masked(nationalId: string): string {
    return '•'.repeat(Math.max(0, nationalId.length - 4)) + nationalId.slice(-4);
  }
}
