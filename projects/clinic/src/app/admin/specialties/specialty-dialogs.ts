import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBilingualField,
  ClgButton,
  ClgDialog,
  ClgEmptyState,
  ClgProgressBar,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable, concatMap, from, toArray } from 'rxjs';

import { AdminReferenceApi, AdminSpecialtiesApi } from '../admin-api';
import { AdminErrors } from '../admin-errors';
import { Specialty, SpecialtyCatalogItem } from '../admin.models';

/** Codes the server sends without a field, and the field they belong to. */
const NAME_CODE_FIELDS = { 'specialty.duplicate': 'nameEn' } as const;

export interface EnableFromCatalogData {
  /** The org's specialties, active or not: their catalog entries are not offered again. */
  existing: readonly Specialty[];
}

/** "Enable from list": catalog entries the org has not enabled yet. Closes with true on change. */
@Component({
  selector: 'app-enable-from-catalog-dialog',
  imports: [TranslocoPipe, ClgButton, ClgDialog, ClgEmptyState, ClgProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="admin.specialties.enableFromList">
      @if (loading()) {
        <clg-progress-bar />
      } @else if (available().length === 0) {
        <clg-empty-state titleKey="admin.specialties.catalogDone" />
      } @else {
        <ul class="flex max-h-80 flex-col gap-1 overflow-y-auto">
          @for (item of available(); track item.code) {
            <li>
              <label
                class="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 py-2 hover:bg-forest-50 has-checked:bg-forest-50 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-forest-700"
              >
                <input
                  type="checkbox"
                  class="size-4 shrink-0 accent-forest-700 focus-visible:outline-none"
                  data-testid="catalog-item"
                  [value]="item.code"
                  [checked]="chosen().has(item.code)"
                  (change)="toggle(item.code)"
                />
                <span class="text-ink-900">{{ name(item) }}</span>
                <span class="ms-auto text-sm text-ink-600" [attr.lang]="otherLang()">
                  {{ otherName(item) }}
                </span>
              </label>
            </li>
          }
        </ul>
      }
      <ng-container clgDialogActions>
        <button clgButton type="button" (click)="ref.close(changed)">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="primary"
          type="button"
          data-testid="enable-chosen"
          [disabled]="chosen().size === 0 || saving()"
          (click)="enable()"
        >
          {{ 'admin.specialties.enableChosen' | transloco: { n: chosen().size } }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class EnableFromCatalogDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly data = inject<EnableFromCatalogData>(DIALOG_DATA);
  private readonly api = inject(AdminSpecialtiesApi);
  private readonly reference = inject(AdminReferenceApi);
  private readonly errors = inject(AdminErrors);
  private readonly language = inject(LanguageService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  private readonly catalog = signal<SpecialtyCatalogItem[]>([]);
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected changed = false;

  protected readonly available = computed(() => {
    const taken = new Set(this.data.existing.map((s) => s.catalogCode).filter((c) => c));
    return this.catalog().filter((item) => !taken.has(item.code));
  });
  protected readonly otherLang = computed(() => (this.language.language() === 'ar' ? 'en' : 'ar'));

  constructor() {
    this.reference.specialtyCatalog().subscribe({
      next: (catalog) => {
        this.catalog.set(catalog);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected name(item: SpecialtyCatalogItem): string {
    return this.language.language() === 'ar' ? item.nameAr : item.nameEn;
  }

  protected otherName(item: SpecialtyCatalogItem): string {
    return this.language.language() === 'ar' ? item.nameEn : item.nameAr;
  }

  protected toggle(code: string): void {
    const next = new Set(this.chosen());
    if (!next.delete(code)) {
      next.add(code);
    }
    this.chosen.set(next);
  }

  protected enable(): void {
    this.saving.set(true);
    from([...this.chosen()])
      .pipe(
        concatMap((catalogCode) => this.api.create({ catalogCode })),
        toArray(),
      )
      .subscribe({
        next: () => this.ref.close(true),
        error: (error: unknown) => {
          this.saving.set(false);
          this.changed = true; // some may have been enabled before the failure
          this.errors.handle(error);
        },
      });
  }
}

export interface SpecialtyNameData {
  /** Rename this specialty; leave out to add a custom one. */
  specialty?: Specialty;
}

/** "Add custom" and "Rename": both names. Rename reads the specialty first, for its ETag. */
@Component({
  selector: 'app-specialty-name-dialog',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgBilingualField,
    ClgButton,
    ClgDialog,
    ClgProgressBar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog [titleKey]="renaming ? 'admin.specialties.rename' : 'admin.specialties.addCustom'">
      @if (loading()) {
        <clg-progress-bar />
      }
      <form [formGroup]="form" (ngSubmit)="save()" novalidate id="specialty-name-form">
        <clg-bilingual-field
          labelKey="admin.fields.specialtyName"
          arField="nameAr"
          enField="nameEn"
          [ar]="form.controls.nameAr"
          [en]="form.controls.nameEn"
        />
      </form>
      <ng-container clgDialogActions>
        <button clgButton type="button" (click)="ref.close(false)">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="primary"
          type="submit"
          form="specialty-name-form"
          data-testid="save"
          [disabled]="saving() || loading()"
        >
          {{ 'admin.actions.save' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class SpecialtyNameDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly data = inject<SpecialtyNameData>(DIALOG_DATA, { optional: true }) ?? {};
  private readonly api = inject(AdminSpecialtiesApi);
  private readonly errors = inject(AdminErrors);

  protected readonly renaming = !!this.data.specialty;
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private etag = '';

  readonly form = new FormGroup({
    nameAr: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
    nameEn: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
  });

  constructor() {
    if (this.data.specialty) {
      this.form.reset({ nameAr: this.data.specialty.nameAr, nameEn: this.data.specialty.nameEn });
      this.load();
    }
  }

  /** Reads the specialty and its ETag (again after a 412). */
  load(): void {
    const specialty = this.data.specialty;
    if (!specialty) {
      return;
    }
    this.loading.set(true);
    this.api.get(specialty.id).subscribe({
      next: ({ value, etag }) => {
        this.etag = etag;
        this.form.reset({ nameAr: value.nameAr, nameEn: value.nameEn });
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
    const body = {
      nameAr: this.form.controls.nameAr.value.trim(),
      nameEn: this.form.controls.nameEn.value.trim(),
    };
    const specialty = this.data.specialty;
    const request: Observable<unknown> = specialty
      ? this.api.rename(specialty.id, body, this.etag)
      : this.api.create(body);
    this.saving.set(true);
    request.subscribe({
      next: () => this.ref.close(true),
      error: (error: unknown) => {
        this.saving.set(false);
        if (this.errors.handle(error, { codeFields: NAME_CODE_FIELDS }).stale) {
          this.load();
        }
      },
    });
  }
}
