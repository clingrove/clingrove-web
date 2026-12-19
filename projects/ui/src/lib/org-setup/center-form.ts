import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable, forkJoin, of } from 'rxjs';

import { ClgBadge } from '../components/badge.component';
import { ClgButton } from '../components/button.directive';
import { ClgCheckChip } from '../components/check-chip.directive';
import { ClgInput } from '../components/input.component';
import { ClgProgressBar } from '../components/progress-bar.component';
import { ClgSectionCard } from '../components/section-card.component';
import { ClgSelect, ClgSelectOption } from '../components/select.component';
import { ClgBilingualField } from '../forms/bilingual-field.component';
import { ClgControlErrorPipe } from '../forms/control-error';
import { egyptianPhoneValidator, toNationalPhone } from '../forms/egyptian-phone';
import { localName, nationalPhone } from '../forms/names';
import { ClgPhoneInput } from '../forms/phone-input.component';
import { nonEmptyListValidator, notInPastValidator, orNull } from '../forms/validators';
import { FormErrorsService } from '../http/form-errors.service';
import { IdempotencyKeys } from '../http/idempotency';
import { WriteErrors } from '../http/write-errors';
import {
  Center,
  CenterFormBackend,
  CenterRequest,
  GovernorateItem,
  ReferenceBackend,
  SpecialtiesBackend,
  Specialty,
} from './org-setup.models';

/** Codes the server sends without a field, and the field they belong to. */
const CODE_FIELDS = {
  'center.duplicate-name': 'nameEn',
  'center.specialty-required': 'specialtyIds',
  'center.specialty-inactive': 'specialtyIds',
  'center.specialty-in-use': 'specialtyIds',
} as const;

interface SpecialtyOption {
  id: string;
  nameAr: string;
  nameEn: string;
  active: boolean;
}

function text(validators: ValidatorFn[] = []) {
  return new FormControl('', { nonNullable: true, validators });
}

const required = (max: number) => [Validators.required, Validators.maxLength(max)];

/**
 * Create or edit a center of an organization (LLD-TA-01 §5.3): the form, its checks and the
 * write. Creates send an Idempotency-Key; edits read the center first and send its ETag in
 * If-Match, and reload it after a 412. The host page gives the APIs, the cancel link and
 * reacts to (saved).
 */
@Component({
  selector: 'clg-center-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    ClgBadge,
    ClgBilingualField,
    ClgButton,
    ClgCheckChip,
    ClgControlErrorPipe,
    ClgInput,
    ClgPhoneInput,
    ClgProgressBar,
    ClgSectionCard,
    ClgSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @if (loading()) {
      <clg-progress-bar />
    }
    <form class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="save()" novalidate>
      @let f = form.controls;

      <clg-section-card titleKey="common.orgSetup.centers.sections.center">
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <clg-bilingual-field
            class="md:col-span-2"
            labelKey="common.orgSetup.fields.centerName"
            arField="nameAr"
            enField="nameEn"
            [ar]="f.nameAr"
            [en]="f.nameEn"
          />
        </div>
      </clg-section-card>

      <clg-section-card titleKey="common.orgSetup.centers.sections.license">
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <clg-input
            labelKey="common.orgSetup.fields.mohLicenseNo"
            field="mohLicenseNo"
            dir="ltr"
            formControlName="mohLicenseNo"
            [error]="f.mohLicenseNo | clgControlError"
          />
          <clg-input
            type="date"
            labelKey="common.orgSetup.fields.mohLicenseExpiry"
            field="mohLicenseExpiry"
            formControlName="mohLicenseExpiry"
            [error]="f.mohLicenseExpiry | clgControlError"
          />
          <clg-input
            labelKey="common.orgSetup.fields.etaBranchCode"
            field="etaBranchCode"
            dir="ltr"
            formControlName="etaBranchCode"
            [error]="f.etaBranchCode | clgControlError"
          />
        </div>
      </clg-section-card>

      <clg-section-card titleKey="common.orgSetup.centers.sections.location">
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <clg-select
            labelKey="common.orgSetup.fields.governorate"
            placeholderKey="common.choose"
            field="governorateCode"
            [options]="governorateOptions()"
            formControlName="governorateCode"
            [error]="f.governorateCode | clgControlError"
          />
          <clg-input
            labelKey="common.orgSetup.fields.city"
            field="city"
            formControlName="city"
            [error]="f.city | clgControlError"
          />
          <clg-input
            class="md:col-span-2"
            labelKey="common.orgSetup.fields.address"
            field="address"
            formControlName="address"
            [error]="f.address | clgControlError"
          />
          <clg-phone-input
            kind="any"
            labelKey="common.orgSetup.fields.phone"
            field="phone"
            [control]="f.phone"
          />
        </div>
      </clg-section-card>

      <clg-section-card titleKey="common.orgSetup.fields.centerSpecialties">
        <fieldset class="flex flex-col gap-2">
          <!-- The section card shows the title; the legend still names the group. -->
          <legend class="sr-only">
            {{ 'common.orgSetup.fields.centerSpecialties' | transloco }}
          </legend>
          @if (readOnlySpecialties()) {
            <!-- Shown only: the save sends them back unchanged. -->
            <ul class="flex flex-wrap gap-1.5">
              @for (s of center()?.specialties ?? []; track s.id) {
                <li data-testid="center-specialty-chip">
                  <clg-badge
                    [tone]="s.active ? 'info' : 'neutral'"
                    [class.line-through]="!s.active"
                  >
                    {{ name(s) }}
                  </clg-badge>
                </li>
              } @empty {
                <li class="text-ink-500">—</li>
              }
            </ul>
          } @else {
            @if (specialtyOptions().length === 0 && !loading()) {
              <p class="text-sm text-ink-600" data-testid="no-specialties">
                {{ 'common.orgSetup.centers.noSpecialties' | transloco }}
              </p>
            }
            <ul class="flex flex-wrap gap-2">
              @for (s of specialtyOptions(); track s.id) {
                <li>
                  <label clgCheckChip [class.text-ink-500]="!s.active">
                    <input
                      type="checkbox"
                      data-testid="center-specialty"
                      [value]="s.id"
                      [checked]="chosen().includes(s.id)"
                      [disabled]="!s.active && !chosen().includes(s.id)"
                      (change)="toggle(s.id, $event)"
                    />
                    <span>{{ name(s) }}</span>
                    @if (!s.active) {
                      <span class="text-xs">({{ 'common.status.inactive' | transloco }})</span>
                    }
                  </label>
                </li>
              }
            </ul>
          }
          @if (
            (f.specialtyIds | clgControlError) ?? formErrors.errors()['specialtyIds'];
            as message
          ) {
            <p
              class="flex items-start gap-1.5 text-sm text-danger-700"
              role="alert"
              data-testid="specialties-error"
            >
              <svg
                class="mt-0.5 size-4 shrink-0"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fill-rule="evenodd"
                  d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                  clip-rule="evenodd"
                />
              </svg>
              <span>{{ message }}</span>
            </p>
          }
        </fieldset>
      </clg-section-card>

      <!-- Stays in view at the bottom of a long form. -->
      <div
        class="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center gap-2 border-t border-ink-200 bg-paper py-4"
      >
        <a
          clgButton
          variant="ghost"
          data-testid="cancel"
          [routerLink]="cancelLink()"
          [queryParams]="cancelQuery()"
        >
          {{ 'common.actions.cancel' | transloco }}
        </a>
        <button
          clgButton
          variant="primary"
          type="submit"
          class="ms-auto"
          data-testid="save"
          [disabled]="saving() || loading()"
        >
          {{ 'common.actions.save' | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class ClgCenterForm implements OnInit {
  private readonly errors = inject(WriteErrors);
  private readonly language = inject(LanguageService);
  protected readonly formErrors = inject(FormErrorsService);
  private readonly keys = new IdempotencyKeys();

  /** The center to edit; missing when creating. */
  readonly centerId = input<string>();
  readonly centers = input.required<CenterFormBackend>();
  /** The org's specialties to choose from; not read when they are read-only. */
  readonly specialties = input<Pick<SpecialtiesBackend, 'list'>>();
  readonly reference = input.required<Pick<ReferenceBackend, 'governorates'>>();
  /** Show the center's specialties as chips and send them back unchanged. */
  readonly readOnlySpecialties = input(false);
  /** Where Cancel goes. */
  readonly cancelLink = input.required<string | readonly unknown[]>();
  readonly cancelQuery = input<Record<string, string> | null>(null);
  /** The center was created or updated. */
  readonly saved = output<void>();

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private readonly governorates = signal<GovernorateItem[]>([]);
  private readonly specialtyList = signal<Specialty[]>([]);
  protected readonly center = signal<Center | null>(null);
  private etag = '';

  readonly form = new FormGroup({
    nameAr: text(required(150)),
    nameEn: text(required(150)),
    mohLicenseNo: text(required(30)),
    mohLicenseExpiry: text([
      Validators.required,
      notInPastValidator(() => this.center()?.mohLicenseExpiry ?? null),
    ]),
    etaBranchCode: text([Validators.maxLength(10)]),
    governorateCode: text([Validators.required]),
    city: text(required(100)),
    address: text(required(300)),
    phone: text([Validators.required, egyptianPhoneValidator]),
    specialtyIds: new FormControl<string[]>([], {
      nonNullable: true,
      validators: [nonEmptyListValidator('center.specialty-required')],
    }),
  });

  protected readonly chosen = signal<string[]>([]);

  protected readonly governorateOptions = computed<ClgSelectOption[]>(() =>
    this.governorates().map((g) => ({ value: g.code, label: localName(g, this.lang()) })),
  );

  /** Active specialties, plus inactive ones the center already offers (they can only be removed). */
  protected readonly specialtyOptions = computed<SpecialtyOption[]>(() => {
    const active = this.specialtyList().filter((s) => s.active);
    const ids = new Set(active.map((s) => s.id));
    const kept = (this.center()?.specialties ?? []).filter((s) => !ids.has(s.id));
    return [...active, ...kept.map((s) => ({ ...s, active: false }))];
  });

  private readonly lang = computed(() => this.language.language());

  constructor() {
    this.form.controls.specialtyIds.valueChanges.subscribe((ids) => this.chosen.set(ids));
  }

  ngOnInit(): void {
    this.loading.set(true);
    const specialties = this.readOnlySpecialties() ? undefined : this.specialties();
    forkJoin([
      this.reference().governorates(),
      specialties ? specialties.list() : of([]),
    ]).subscribe({
      next: ([governorates, specialties]) => {
        this.governorates.set(governorates);
        this.specialtyList.set(specialties);
        if (this.centerId()) {
          this.reload();
        } else {
          this.loading.set(false);
        }
      },
      error: () => this.loading.set(false),
    });
  }

  protected name(item: { nameAr: string; nameEn: string }): string {
    return localName(item, this.lang());
  }

  protected toggle(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const ids = this.form.controls.specialtyIds.value.filter((x) => x !== id);
    this.form.controls.specialtyIds.setValue(checked ? [...ids, id] : ids);
    this.form.controls.specialtyIds.markAsTouched();
    this.formErrors.clear('specialtyIds');
  }

  /** Reads the center and its ETag (again after a 412). */
  reload(): void {
    const id = this.centerId();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.centers()
      .get(id)
      .subscribe({
        next: ({ value, etag }) => {
          this.show(value, etag);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) {
      return;
    }
    const id = this.centerId();
    const body = this.request();
    const centers = this.centers();
    let call: Observable<unknown>;
    if (id) {
      call = centers.update(id, body, this.etag);
    } else if (centers.create) {
      call = centers.create(body, this.keys.key());
    } else {
      return;
    }
    this.saving.set(true);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.keys.settle();
        this.saved.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.keys.settle('', error);
        if (this.errors.handle(error, { codeFields: CODE_FIELDS }).stale) {
          this.reload();
        }
      },
    });
  }

  private show(center: Center, etag: string): void {
    this.etag = etag;
    this.center.set(center);
    this.form.reset({
      nameAr: center.nameAr,
      nameEn: center.nameEn,
      mohLicenseNo: center.mohLicenseNo,
      mohLicenseExpiry: center.mohLicenseExpiry,
      etaBranchCode: center.etaBranchCode ?? '',
      governorateCode: center.governorate.code,
      city: center.city,
      address: center.address,
      phone: nationalPhone(center.phone),
      specialtyIds: center.specialties.map((s) => s.id),
    });
  }

  private request(): CenterRequest {
    const v = this.form.getRawValue();
    return {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      mohLicenseNo: v.mohLicenseNo.trim(),
      mohLicenseExpiry: v.mohLicenseExpiry,
      etaBranchCode: orNull(v.etaBranchCode),
      governorateCode: v.governorateCode,
      city: v.city.trim(),
      address: v.address.trim(),
      phone: toNationalPhone(v.phone),
      specialtyIds: v.specialtyIds,
    };
  }
}
