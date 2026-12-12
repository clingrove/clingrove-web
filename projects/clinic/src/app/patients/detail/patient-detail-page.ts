import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@clingrove/auth';
import { LanguageService } from '@clingrove/i18n';
import {
  ClgBadge,
  ClgBadgeTone,
  ClgButton,
  ClgDialogService,
  ClgEmptyState,
  ClgProgressBar,
  ToastService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminErrors } from '../../admin/admin-errors';
import { DOCTOR, ORG_ADMIN, RECEPTIONIST } from '../../menu';
import { PatientsApi } from '../patients-api';
import {
  InactiveReason,
  PatientDetail,
  PatientIdentity,
  PatientStatus,
  PatientStatusView,
} from '../patients.models';
import { ReasonDialog, ReasonDialogData } from '../register/reason-dialog';
import { GOVERNORATES, NATIONALITIES } from '../register/reference';
import { RegisterHandoff } from '../register/register-handoff';
import { SetInactiveDialog, SetInactiveDialogData } from './set-inactive-dialog';

/** How long revealed IDs stay on screen (LLD-PAT-03 §1 "Show"). */
export const REVEAL_MS = 30_000;

export type PatientTab =
  'demographics' | 'identifiers' | 'guardians' | 'coverage' | 'consents' | 'history';

export const PATIENT_TABS: readonly PatientTab[] = [
  'demographics',
  'identifiers',
  'guardians',
  'coverage',
  'consents',
  'history',
];

const STATUS_TONES: Readonly<Record<PatientStatus, ClgBadgeTone>> = {
  PROVISIONAL: 'warning',
  REGISTERED: 'success',
  INACTIVE: 'neutral',
};

/**
 * Who may reactivate (LLD-PAT-03 §3): DECEASED only an Org Admin, LINKED_TO_EXISTING nobody,
 * the rest a receptionist. The server decides; this only hides buttons that would be refused.
 */
export function canReactivate(reason: InactiveReason | null, roles: readonly string[]): boolean {
  switch (reason) {
    case 'DECEASED':
      return roles.includes(ORG_ADMIN);
    case 'EXPIRED_PROVISIONAL':
    case 'PATIENT_REQUEST':
      return roles.includes(RECEPTIONIST);
    default:
      return false;
  }
}

/**
 * Patient detail (LLD-PAT-03 §7): header with names, MRN, status and badges; tabs Demographics ·
 * Identifiers (masked; "Show" reveals the full IDs for 30 s, audited, never cached) · Guardians ·
 * Coverage · Consents · History. Read-only for doctors and for Inactive patients. Only the
 * patient id is in the URL; no personal data.
 */
@Component({
  selector: 'app-patient-detail-page',
  imports: [TranslocoPipe, ClgBadge, ClgButton, ClgEmptyState, ClgProgressBar, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-5xl flex-col gap-6">
      <a routerLink="/patients" class="text-sm text-grove-700 hover:underline" data-testid="back">
        {{ 'patients.detail.back' | transloco }}
      </a>
      @if (loading()) {
        <clg-progress-bar />
      }
      @if (notFound()) {
        <clg-empty-state titleKey="errors.patient.not-found" data-testid="not-found" />
      }
      @if (patient(); as p) {
        <header
          class="flex flex-wrap items-end justify-between gap-4 border-s-4 border-gold-400 ps-4"
          data-testid="patient-header"
        >
          <div class="flex min-w-0 flex-col gap-1">
            <p class="text-xs font-semibold tracking-[0.2em] text-grove-700 uppercase">
              {{ 'patients.detail.eyebrow' | transloco }}
            </p>
            <h2 class="text-2xl leading-tight md:text-3xl" data-testid="patient-name">
              {{ name(p) }}
            </h2>
            @if (otherName(p); as other) {
              <p class="text-sm text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">{{ other }}</p>
            }
            <div class="flex flex-wrap items-center gap-2 text-sm">
              <span>{{ 'patients.columns.mrn' | transloco }}:</span>
              <span dir="ltr" class="font-mono" data-testid="patient-mrn">{{ p.mrn ?? '—' }}</span>
              <clg-badge [tone]="tone(p.status)" data-testid="status-badge">
                {{ 'patients.status.' + p.status | transloco }}
              </clg-badge>
              @if (p.inactiveReason) {
                <clg-badge tone="neutral" data-testid="reason-badge">
                  {{ 'patients.detail.reasons.' + p.inactiveReason | transloco }}
                </clg-badge>
              }
              @if (p.registeredVia === 'QR_FORM') {
                <clg-badge tone="info" data-testid="self-check-in-badge">
                  {{ 'patients.detail.badges.selfCheckIn' | transloco }}
                </clg-badge>
              }
              @if (p.adultUpdateDue) {
                <clg-badge tone="warning" data-testid="adult-update-badge">
                  {{ 'patients.detail.badges.adultUpdateDue' | transloco }}
                </clg-badge>
              }
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 empty:hidden" data-testid="actions">
            @if (!readOnly()) {
              @if (p.status === 'PROVISIONAL') {
                <button
                  clgButton
                  variant="primary"
                  type="button"
                  data-testid="register"
                  (click)="register(p)"
                >
                  {{ 'patients.register.complete' | transloco }}
                </button>
              }
              <button
                clgButton
                type="button"
                data-testid="set-inactive"
                [disabled]="busy()"
                (click)="setInactive(p)"
              >
                {{ 'patients.detail.inactive.action' | transloco }}
              </button>
            }
            @if (p.status === 'INACTIVE' && reactivatable()) {
              <button
                clgButton
                type="button"
                data-testid="reactivate"
                [disabled]="busy()"
                (click)="reactivate(p)"
              >
                {{ 'patients.register.duplicate.reactivate' | transloco }}
              </button>
            }
          </div>
        </header>

        @if (readOnly()) {
          <p
            class="rounded-md border-s-4 border-ink-300 bg-ink-50 px-3 py-2 text-sm text-ink-700"
            role="note"
            data-testid="read-only"
          >
            {{
              (p.status === 'INACTIVE'
                ? 'patients.detail.readOnlyInactive'
                : 'patients.detail.readOnlyDoctor'
              ) | transloco
            }}
          </p>
        }

        <div
          class="flex flex-wrap gap-1 border-b border-ink-200"
          role="tablist"
          [attr.aria-label]="'patients.detail.tabsLabel' | transloco"
        >
          @for (key of tabs; track key) {
            <button
              type="button"
              role="tab"
              class="-mb-px border-b-2 px-3 py-2 text-sm"
              [class.border-grove-700]="tab() === key"
              [class.font-semibold]="tab() === key"
              [class.border-transparent]="tab() !== key"
              [id]="'tab-' + key"
              [attr.aria-selected]="tab() === key"
              [attr.aria-controls]="'panel-' + key"
              [attr.tabindex]="tab() === key ? 0 : -1"
              [attr.data-testid]="'tab-' + key"
              (click)="selectTab(key)"
              (keydown)="onTabKey($event)"
            >
              {{ 'patients.detail.tabs.' + key | transloco }}
            </button>
          }
        </div>

        <div
          role="tabpanel"
          class="rounded-lg border border-ink-200 bg-surface p-4 shadow-sm md:p-6"
          [id]="'panel-' + tab()"
          [attr.aria-labelledby]="'tab-' + tab()"
          [attr.data-testid]="'panel-' + tab()"
        >
          @switch (tab()) {
            @case ('demographics') {
              <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                @for (row of demographics(); track row.key) {
                  <div class="flex flex-col" data-testid="field">
                    <dt class="text-xs text-ink-600">{{ row.key | transloco }}</dt>
                    <dd class="text-ink-900" [attr.dir]="row.ltr ? 'ltr' : null">
                      @if (row.value) {
                        {{ row.translate ? (row.value | transloco) : row.value }}
                      } @else {
                        —
                      }
                    </dd>
                  </div>
                }
              </dl>
            }
            @case ('identifiers') {
              <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2" aria-live="polite">
                <div class="flex flex-col">
                  <dt class="text-xs text-ink-600">
                    {{ 'patients.fields.nationalId' | transloco }}
                  </dt>
                  <dd dir="ltr" class="font-mono text-ink-900" data-testid="national-id">
                    {{ identity()?.nationalId ?? p.nationalIdMasked ?? '—' }}
                  </dd>
                </div>
                <div class="flex flex-col">
                  <dt class="text-xs text-ink-600">
                    {{ 'patients.fields.passportNumber' | transloco }}
                  </dt>
                  <dd dir="ltr" class="font-mono text-ink-900" data-testid="passport">
                    {{ identity()?.passportNumber ?? p.passportMasked ?? '—' }}
                    @if (p.passportCountry) {
                      <span class="text-xs text-ink-600">({{ p.passportCountry }})</span>
                    }
                  </dd>
                </div>
                @if (identity()?.cardExpiry; as expiry) {
                  <div class="flex flex-col">
                    <dt class="text-xs text-ink-600">
                      {{ 'patients.detail.cardExpiry' | transloco }}
                    </dt>
                    <dd dir="ltr" class="text-ink-900" data-testid="card-expiry">{{ expiry }}</dd>
                  </div>
                }
              </dl>
              @if (p.nationalIdMasked || p.passportMasked) {
                <div class="mt-4 flex items-center gap-3">
                  @if (identity()) {
                    <button clgButton type="button" data-testid="hide-ids" (click)="hideIds()">
                      {{ 'patients.detail.hide' | transloco }}
                    </button>
                    <span class="text-xs text-ink-600" data-testid="reveal-hint">
                      {{ 'patients.detail.revealHint' | transloco }}
                    </span>
                  } @else {
                    <button
                      clgButton
                      type="button"
                      data-testid="show-ids"
                      [disabled]="revealing()"
                      (click)="showIds(p)"
                    >
                      {{ 'patients.detail.show' | transloco }}
                    </button>
                  }
                </div>
              }
            }
            @case ('history') {
              <ol class="flex flex-col gap-2 text-sm">
                @for (event of history(); track event.key) {
                  <li class="flex flex-wrap gap-2" data-testid="history-event">
                    <span dir="ltr" class="font-mono text-ink-600">{{ event.at }}</span>
                    <span class="text-ink-900">{{ event.key | transloco }}</span>
                    @if (event.reasonKey) {
                      <span class="text-ink-600">· {{ event.reasonKey | transloco }}</span>
                    }
                  </li>
                } @empty {
                  <li class="text-ink-600">{{ 'patients.detail.historyEmpty' | transloco }}</li>
                }
              </ol>
            }
            @default {
              <clg-empty-state titleKey="patients.detail.later" data-testid="later" />
            }
          }
        </div>
      }
    </section>
  `,
})
export class PatientDetailPage implements OnInit {
  /** Route param (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly api = inject(PatientsApi);
  private readonly auth = inject(AuthService);
  private readonly dialogs = inject(ClgDialogService);
  private readonly errors = inject(AdminErrors);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly handoff = inject(RegisterHandoff);
  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tabs = PATIENT_TABS;
  protected readonly tab = signal<PatientTab>('demographics');
  protected readonly patient = signal<PatientDetail | null>(null);
  protected readonly loading = signal(false);
  protected readonly notFound = signal(false);
  protected readonly busy = signal(false);
  /** Full IDs while revealed; in this signal only, cleared after REVEAL_MS. */
  protected readonly identity = signal<PatientIdentity | null>(null);
  protected readonly revealing = signal(false);
  private revealTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly ar = () => this.language.language() === 'ar';

  private readonly roles = computed(() => this.auth.roles());
  /** Doctors only read (PAT-90 §5); a receptionist who is also a doctor may still edit. */
  private readonly isDoctorOnly = computed(
    () => this.roles().includes(DOCTOR) && !this.roles().includes(RECEPTIONIST),
  );
  protected readonly readOnly = computed(
    () =>
      this.isDoctorOnly() ||
      !this.roles().includes(RECEPTIONIST) ||
      this.patient()?.status === 'INACTIVE',
  );
  protected readonly reactivatable = computed(() =>
    canReactivate(this.patient()?.inactiveReason ?? null, this.roles()),
  );

  protected readonly demographics = computed(() => {
    const p = this.patient();
    if (!p) {
      return [];
    }
    const ar = this.ar();
    const nationality = NATIONALITIES.find((n) => n.code === p.nationalityCode);
    const governorate = GOVERNORATES.find((g) => g.code === p.address?.governorateCode);
    const label = (item?: { nameAr: string; nameEn: string }) =>
      item ? (ar ? item.nameAr : item.nameEn) : null;
    return [
      { key: 'patients.fields.nameAr', value: p.fullNameAr, ltr: false, translate: false },
      {
        key: 'patients.register.personal.nameEn',
        value: p.fullNameEn,
        ltr: true,
        translate: false,
      },
      {
        key: 'patients.register.personal.gender',
        value: this.genderText(p),
        ltr: false,
        translate: true,
      },
      {
        key: 'patients.register.personal.dateOfBirth',
        value: p.dateOfBirth,
        ltr: true,
        translate: false,
      },
      {
        key: 'patients.register.identity.nationality',
        value: label(nationality) ?? p.nationalityCode,
        ltr: false,
        translate: false,
      },
      { key: 'patients.fields.mobile', value: p.mobile, ltr: true, translate: false },
      {
        key: 'patients.register.contact.governorate',
        value: label(governorate) ?? p.address?.governorateCode ?? null,
        ltr: false,
        translate: false,
      },
      { key: 'patients.detail.city', value: p.address?.city ?? null, ltr: false, translate: false },
      {
        key: 'patients.detail.address',
        value: p.address?.address ?? null,
        ltr: false,
        translate: false,
      },
      { key: 'patients.detail.occupation', value: p.occupation, ltr: false, translate: false },
    ];
  });

  protected readonly history = computed(() => {
    const p = this.patient();
    if (!p) {
      return [];
    }
    const events: { key: string; at: string; reasonKey?: string }[] = [];
    if (p.registeredAt) {
      events.push({ key: 'patients.detail.history.registered', at: day(p.registeredAt) });
    }
    if (p.status === 'INACTIVE' && p.inactiveAt) {
      events.push({
        key: 'patients.detail.history.inactive',
        at: day(p.inactiveAt),
        reasonKey: p.inactiveReason ? `patients.detail.reasons.${p.inactiveReason}` : undefined,
      });
    }
    if (p.dateOfDeath) {
      events.push({ key: 'patients.detail.history.deceased', at: p.dateOfDeath });
    }
    return events;
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.hideIds());
  }

  ngOnInit(): void {
    this.load();
  }

  protected selectTab(key: PatientTab): void {
    this.tab.set(key);
  }

  /** Arrow keys move between tabs (start/end follow the reading direction). */
  protected onTabKey(event: KeyboardEvent): void {
    const forward = this.ar() ? 'ArrowLeft' : 'ArrowRight';
    const back = this.ar() ? 'ArrowRight' : 'ArrowLeft';
    if (event.key !== forward && event.key !== back) {
      return;
    }
    event.preventDefault();
    const index = this.tabs.indexOf(this.tab());
    const step = event.key === forward ? 1 : -1;
    const next = this.tabs[(index + step + this.tabs.length) % this.tabs.length];
    this.tab.set(next);
    (event.currentTarget as HTMLElement).querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  }

  /** "Show": the audited GET …/identity; hidden again after REVEAL_MS. */
  protected showIds(p: PatientDetail): void {
    if (this.revealing()) {
      return;
    }
    this.revealing.set(true);
    this.api
      .identity(p.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (identity) => {
          this.revealing.set(false);
          this.identity.set(identity);
          this.clearTimer();
          this.revealTimer = setTimeout(() => this.hideIds(), REVEAL_MS);
        },
        error: (error: unknown) => {
          this.revealing.set(false);
          this.errors.handle(error);
        },
      });
  }

  protected hideIds(): void {
    this.clearTimer();
    this.identity.set(null);
  }

  /** Opens Register for this Provisional; name, mobile and center go in memory, not the URL. */
  protected register(p: PatientDetail): void {
    this.handoff.givePrefill({
      id: p.id,
      nameAr: p.fullNameAr,
      nameEn: p.fullNameEn,
      mobile: p.mobile,
      centerId: p.registeredCenterId,
    });
    void this.router.navigate(['/patients', p.id, 'register']);
  }

  protected setInactive(p: PatientDetail): void {
    this.dialogs
      .open<PatientStatusView, SetInactiveDialogData>(SetInactiveDialog, {
        data: { patientId: p.id, status: p.status, dateOfBirth: p.dateOfBirth },
      })
      .closed.subscribe((status) => {
        if (status) {
          this.load();
        }
      });
  }

  protected reactivate(p: PatientDetail): void {
    const data: ReasonDialogData = {
      titleKey: 'patients.register.reactivate.title',
      introKey: 'patients.register.reactivate.intro',
      labelKey: 'patients.register.reactivate.note',
      saveKey: 'patients.register.duplicate.reactivate',
    };
    this.dialogs.open<string, ReasonDialogData>(ReasonDialog, { data }).closed.subscribe((note) => {
      if (!note) {
        return;
      }
      this.busy.set(true);
      this.api.reactivate(p.id, note).subscribe({
        next: () => {
          this.busy.set(false);
          this.toasts.success('patients.register.reactivate.done');
          this.load();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errors.handle(error);
        },
      });
    });
  }

  protected name(p: PatientDetail): string {
    return (this.ar() ? p.fullNameAr : p.fullNameEn) ?? p.fullNameAr ?? p.fullNameEn ?? '';
  }

  protected otherName(p: PatientDetail): string | null {
    const other = this.ar() ? p.fullNameEn : p.fullNameAr;
    return other && other !== this.name(p) ? other : null;
  }

  protected tone(status: PatientStatus): ClgBadgeTone {
    return STATUS_TONES[status] ?? 'neutral';
  }

  private genderText(p: PatientDetail): string | null {
    return p.gender ? `patients.register.gender.${p.gender}` : null;
  }

  private load(): void {
    this.hideIds();
    this.loading.set(true);
    this.notFound.set(false);
    this.api
      .get(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (patient) => {
          this.loading.set(false);
          this.patient.set(patient);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          const result = this.errors.handle(error, { inline: true });
          if (result.status >= 400 && result.status < 500 && result.status !== 401) {
            this.patient.set(null);
            this.notFound.set(true);
          }
        },
      });
  }

  private clearTimer(): void {
    if (this.revealTimer !== null) {
      clearTimeout(this.revealTimer);
      this.revealTimer = null;
    }
  }
}

/** yyyy-MM-dd of an instant, in Africa/Cairo. */
function day(instant: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(instant));
}
