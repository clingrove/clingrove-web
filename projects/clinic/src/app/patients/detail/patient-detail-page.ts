import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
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
  ClgPageHeader,
  ClgProgressBar,
  ToastService,
} from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AdminErrors } from '../../admin/admin-errors';
import { DOCTOR, ORG_ADMIN, RECEPTIONIST } from '../../menu';
import { PatientsApi } from '../patients-api';
import {
  CoverageView,
  InactiveReason,
  PatientDetail,
  PatientIdentity,
  PatientStatus,
  PatientStatusView,
} from '../patients.models';
import { ReasonDialog, ReasonDialogData } from '../register/reason-dialog';
import { GuardianView } from '../register/register.models';
import { GOVERNORATES, NATIONALITIES } from '../register/reference';
import { RegisterHandoff } from '../register/register-handoff';
import { SetInactiveDialog, SetInactiveDialogData, cairoToday } from './set-inactive-dialog';

/** How long revealed IDs stay on screen (LLD-PAT-03 §1 "Show"). */
export const REVEAL_MS = 30_000;

export type PatientTab =
  'demographics' | 'identifiers' | 'guardians' | 'coverage' | 'consents' | 'history';

/** One line of the Demographics tab; `group` puts it under Personal or Contact. */
interface DemographicRow {
  key: string;
  value: string | null;
  ltr: boolean;
  translate: boolean;
  group: 'personal' | 'contact';
  tel?: boolean;
  age?: number | null;
}

const DEMOGRAPHIC_GROUPS = [
  { key: 'personal', titleKey: 'patients.register.steps.personal' },
  { key: 'contact', titleKey: 'patients.register.steps.contact' },
] as const;

/** Whole years from `dateOfBirth` to `today`, both YYYY-MM-DD. */
export function ageOn(dateOfBirth: string, today: string): number {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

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
  imports: [
    TranslocoPipe,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    ClgBadge,
    ClgButton,
    ClgEmptyState,
    ClgPageHeader,
    ClgProgressBar,
    NgTemplateOutlet,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-screen-2xl flex-col gap-6">
      @if (notFound()) {
        <clg-empty-state titleKey="errors.patient.not-found" data-testid="not-found">
          <svg
            clgEmptyStateIcon
            class="mb-1 size-10 text-ink-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M14.25 7.5a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM3 20.25a7.5 7.5 0 0 1 11.25-6.5M16.5 15.75a2.25 2.25 0 1 1 3 2.12c-.45.17-.75.6-.75 1.08v.3M18.75 21.75h.01"
            />
          </svg>
          <a clgButton class="mt-2" variant="secondary" routerLink="/patients" data-testid="back">
            {{ 'patients.detail.back' | transloco }}
          </a>
        </clg-empty-state>
      } @else if (patient(); as p) {
        @if (loading()) {
          <clg-progress-bar />
        }
        <clg-page-header eyebrowKey="patients.detail.eyebrow" data-testid="patient-header">
          <span clgPageHeaderTitle data-testid="patient-name">{{ name(p) }}</span>
          @if (otherName(p); as other) {
            <p class="text-sm text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">{{ other }}</p>
          }
          <div class="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-700">
            <span>
              {{ 'patients.columns.mrn' | transloco }}:
              <span
                dir="ltr"
                class="font-semibold text-ink-900 tabular-nums"
                data-testid="patient-mrn"
                >{{ p.mrn ?? '—' }}</span
              >
            </span>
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

          <div clgPageHeaderActions class="flex flex-wrap items-center gap-2" data-testid="actions">
            @if (!readOnly() && p.status === 'PROVISIONAL') {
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
            @if (p.status === 'INACTIVE' && reactivatable()) {
              <button
                clgButton
                variant="primary"
                type="button"
                data-testid="reactivate"
                [disabled]="busy()"
                (click)="reactivate(p)"
              >
                {{ 'patients.register.duplicate.reactivate' | transloco }}
              </button>
            }
            @if (!readOnly()) {
              <!-- Set inactive is rare and serious: kept in a menu, in red. -->
              <button
                type="button"
                class="inline-flex size-9 items-center justify-center rounded-md border border-ink-300 bg-surface text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 aria-expanded:bg-ink-100"
                data-testid="more-actions"
                [attr.aria-label]="'admin.moreActions' | transloco: { name: name(p) }"
                [cdkMenuTriggerFor]="moreMenu"
                [cdkMenuPosition]="menuPosition"
              >
                <svg class="size-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path
                    d="M3 10a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm5.5 0a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0ZM15.5 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"
                  />
                </svg>
              </button>
            }
          </div>
          <a
            clgButton
            clgPageHeaderActions
            variant="secondary"
            routerLink="/patients"
            data-testid="back"
          >
            {{ 'patients.detail.back' | transloco }}
          </a>
        </clg-page-header>

        <ng-template #moreMenu>
          <div
            cdkMenu
            class="flex w-56 flex-col rounded-lg border border-ink-200 bg-surface p-1.5 shadow-lg"
            data-testid="more-menu"
          >
            <button
              type="button"
              cdkMenuItem
              class="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-sm text-danger-700 outline-none hover:bg-forest-50 focus-visible:bg-forest-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              data-testid="set-inactive"
              [cdkMenuItemDisabled]="busy()"
              (cdkMenuItemTriggered)="setInactive(p)"
            >
              {{ 'patients.detail.inactive.action' | transloco }}
            </button>
          </div>
        </ng-template>

        <ng-template #guardianCard let-g>
          <li
            class="flex flex-col gap-3 rounded-lg border border-ink-200 p-4"
            [class.opacity-70]="!g.active"
            data-testid="guardian-card"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-semibold text-ink-900" data-testid="guardian-name">{{
                guardianName(g)
              }}</span>
              @if (g.primary && g.active) {
                <clg-badge tone="success" data-testid="guardian-primary">
                  {{ 'patients.detail.guardians.primary' | transloco }}
                </clg-badge>
              }
              @if (!g.active) {
                <clg-badge tone="neutral" data-testid="guardian-ended">
                  {{ 'patients.detail.guardians.ended' | transloco }}
                </clg-badge>
              }
            </div>
            @if (guardianOtherName(g); as other) {
              <p class="-mt-2 text-sm text-ink-600" [attr.lang]="ar() ? 'en' : 'ar'">{{ other }}</p>
            }
            <dl class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2 text-sm">
              <dt class="text-ink-600">
                {{ 'patients.detail.guardians.relationship' | transloco }}
              </dt>
              <dd class="font-medium text-ink-900" data-testid="guardian-relationship">
                {{ 'patients.register.relationship.' + g.relationship | transloco }}
                @if (g.relationshipNote) {
                  <span class="font-normal text-ink-600">({{ g.relationshipNote }})</span>
                }
              </dd>
              <dt class="text-ink-600">{{ 'patients.fields.mobile' | transloco }}</dt>
              <dd class="font-medium text-ink-900">
                @if (g.mobile) {
                  <a
                    dir="ltr"
                    class="rounded-sm text-forest-800 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700"
                    data-testid="guardian-mobile"
                    [href]="'tel:' + g.mobile"
                    >{{ g.mobile }}</a
                  >
                } @else {
                  —
                }
              </dd>
              <dt class="text-ink-600">{{ 'patients.detail.guardians.id' | transloco }}</dt>
              <dd class="font-medium text-ink-900">
                <span dir="ltr" class="tabular-nums" data-testid="guardian-id">{{
                  g.idMasked ?? '—'
                }}</span>
              </dd>
            </dl>
          </li>
        </ng-template>

        <ng-template #coverageCard let-c>
          <li
            class="flex flex-col gap-3 rounded-lg border border-ink-200 p-4"
            [class.opacity-70]="!c.active"
            data-testid="coverage-card"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-semibold text-ink-900" data-testid="coverage-payer">{{
                payerName(c)
              }}</span>
              @if (c.primary && c.active) {
                <clg-badge tone="success" data-testid="coverage-primary">
                  {{ 'patients.detail.guardians.primary' | transloco }}
                </clg-badge>
              }
              @if (!c.active) {
                <clg-badge tone="neutral" data-testid="coverage-ended">
                  {{ 'patients.detail.guardians.ended' | transloco }}
                </clg-badge>
              }
            </div>
            <dl class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2 text-sm">
              <dt class="text-ink-600">{{ 'admin.payers.fields.type' | transloco }}</dt>
              <dd class="font-medium text-ink-900">
                {{ 'admin.payers.types.' + c.payerType | transloco }}
              </dd>
              <dt class="text-ink-600">{{ 'patients.detail.coverage.memberNo' | transloco }}</dt>
              <dd class="font-medium text-ink-900">
                <span dir="ltr" data-testid="coverage-member">{{ c.memberNo }}</span>
              </dd>
              @if (c.policyNo) {
                <dt class="text-ink-600">{{ 'patients.detail.coverage.policyNo' | transloco }}</dt>
                <dd class="font-medium text-ink-900">
                  <span dir="ltr">{{ c.policyNo }}</span>
                </dd>
              }
              @if (c.planName) {
                <dt class="text-ink-600">{{ 'patients.detail.coverage.planName' | transloco }}</dt>
                <dd class="font-medium text-ink-900">{{ c.planName }}</dd>
              }
              @if (c.validUntil) {
                <dt class="text-ink-600">
                  {{ 'patients.detail.coverage.validUntil' | transloco }}
                </dt>
                <dd class="font-medium text-ink-900">
                  <span dir="ltr">{{ c.validUntil }}</span>
                </dd>
              }
            </dl>
          </li>
        </ng-template>

        @if (readOnly()) {
          <p
            class="flex items-start gap-2 rounded-md border border-ink-200 bg-ink-50 px-3 py-2 text-sm text-ink-700"
            role="note"
            data-testid="read-only"
          >
            <svg
              class="mt-0.5 size-4 shrink-0 text-ink-500"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fill-rule="evenodd"
                d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z"
                clip-rule="evenodd"
              />
            </svg>
            <span>{{
              (p.status === 'INACTIVE'
                ? 'patients.detail.readOnlyInactive'
                : 'patients.detail.readOnlyDoctor'
              ) | transloco
            }}</span>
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
              class="-mb-px inline-flex min-h-11 items-center rounded-t-md border-b-[3px] px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700"
              [class]="
                tab() === key
                  ? 'border-forest-700 font-semibold text-forest-800'
                  : 'border-transparent font-medium text-ink-600 hover:border-ink-300 hover:text-ink-900'
              "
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
              <div class="grid gap-8 lg:grid-cols-2">
                @for (group of demographicGroups(); track group.key) {
                  <section
                    class="flex flex-col"
                    [attr.aria-labelledby]="'demographics-' + group.key"
                    [attr.data-testid]="'group-' + group.key"
                  >
                    <h3
                      class="flex items-center gap-2 border-b border-ink-200 pb-2 text-base font-semibold text-forest-800"
                      [id]="'demographics-' + group.key"
                    >
                      <span
                        class="inline-flex size-7 items-center justify-center rounded-full bg-forest-50 text-forest-700"
                        aria-hidden="true"
                      >
                        <svg class="size-4" viewBox="0 0 20 20" fill="currentColor">
                          @if (group.key === 'personal') {
                            <path
                              d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z"
                            />
                          } @else {
                            <path
                              fill-rule="evenodd"
                              d="M2 3.5A1.5 1.5 0 0 1 3.5 2h1.148a1.5 1.5 0 0 1 1.465 1.175l.513 2.31a1.5 1.5 0 0 1-1.02 1.756l-.97.322a11.04 11.04 0 0 0 6.302 6.302l.322-.97a1.5 1.5 0 0 1 1.756-1.02l2.31.513A1.5 1.5 0 0 1 18 13.852V15a1.5 1.5 0 0 1-1.5 1.5H15c-7.18 0-13-5.82-13-13V3.5Z"
                              clip-rule="evenodd"
                            />
                          }
                        </svg>
                      </span>
                      {{ group.titleKey | transloco }}
                    </h3>
                    <dl class="divide-y divide-ink-100">
                      @for (row of group.rows; track row.key) {
                        <div
                          class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-4 py-3"
                          data-testid="field"
                        >
                          <dt class="text-sm text-ink-600">{{ row.key | transloco }}</dt>
                          <dd class="font-medium text-ink-900">
                            @if (row.value) {
                              @if (row.tel) {
                                <a
                                  dir="ltr"
                                  class="rounded-sm text-forest-800 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700"
                                  [href]="'tel:' + row.value"
                                  >{{ row.value }}</a
                                >
                              } @else {
                                <span [attr.dir]="row.ltr ? 'ltr' : null">{{
                                  row.translate ? (row.value | transloco) : row.value
                                }}</span>
                              }
                              @if (row.age !== null && row.age !== undefined) {
                                <span class="font-normal text-ink-600" data-testid="age">
                                  · {{ 'patients.detail.age' | transloco: { n: row.age } }}
                                </span>
                              }
                            } @else {
                              <span class="font-normal text-ink-500">—</span>
                            }
                          </dd>
                        </div>
                      }
                    </dl>
                  </section>
                }
              </div>
            }
            @case ('identifiers') {
              <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3" aria-live="polite">
                <div class="flex flex-col gap-0.5">
                  <dt class="text-sm text-ink-600">
                    {{ 'patients.fields.nationalId' | transloco }}
                  </dt>
                  <dd class="text-ink-900">
                    <span dir="ltr" class="tabular-nums" data-testid="national-id">{{
                      identity()?.nationalId ?? p.nationalIdMasked ?? '—'
                    }}</span>
                  </dd>
                </div>
                <div class="flex flex-col gap-0.5">
                  <dt class="text-sm text-ink-600">
                    {{ 'patients.fields.passportNumber' | transloco }}
                  </dt>
                  <dd class="text-ink-900" data-testid="passport">
                    <span dir="ltr" class="tabular-nums">{{
                      identity()?.passportNumber ?? p.passportMasked ?? '—'
                    }}</span>
                    @if (p.passportCountry) {
                      <span class="text-sm text-ink-600">({{ p.passportCountry }})</span>
                    }
                  </dd>
                </div>
                @if (identity()?.cardExpiry; as expiry) {
                  <div class="flex flex-col gap-0.5">
                    <dt class="text-sm text-ink-600">
                      {{ 'patients.detail.cardExpiry' | transloco }}
                    </dt>
                    <dd class="text-ink-900">
                      <span dir="ltr" data-testid="card-expiry">{{ expiry }}</span>
                    </dd>
                  </div>
                }
              </dl>
              @if (p.nationalIdMasked || p.passportMasked) {
                <div class="mt-5 flex flex-wrap items-center gap-3 border-t border-ink-200 pt-4">
                  @if (identity()) {
                    <button clgButton type="button" data-testid="hide-ids" (click)="hideIds()">
                      {{ 'patients.detail.hide' | transloco }}
                    </button>
                    <span class="text-sm text-ink-600" data-testid="reveal-hint">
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
              <ol class="flex flex-col">
                @for (event of history(); track event.key) {
                  <li
                    class="relative flex flex-col gap-0.5 ps-7 pb-5 before:absolute before:start-[7px] before:top-5 before:bottom-0 before:w-px before:bg-ink-200 last:pb-0 last:before:hidden"
                    data-testid="history-event"
                  >
                    <span
                      class="absolute start-0 top-1 size-4 rounded-full border-[3px] border-forest-700 bg-surface"
                      aria-hidden="true"
                    ></span>
                    <span class="font-semibold text-ink-900">{{ event.key | transloco }}</span>
                    <span class="text-sm text-ink-600">
                      <span dir="ltr">{{ event.at }}</span>
                      @if (event.reasonKey) {
                        · {{ event.reasonKey | transloco }}
                      }
                    </span>
                  </li>
                } @empty {
                  <li class="text-ink-600">{{ 'patients.detail.historyEmpty' | transloco }}</li>
                }
              </ol>
            }

            @case ('guardians') {
              @if (guardiansFailed()) {
                <div
                  class="flex flex-col items-start gap-3"
                  role="alert"
                  data-testid="guardians-failed"
                >
                  <p class="text-ink-700">
                    {{ 'patients.detail.guardians.loadFailed' | transloco }}
                  </p>
                  <button clgButton type="button" (click)="loadGuardians()">
                    {{ 'patients.detail.guardians.retry' | transloco }}
                  </button>
                </div>
              } @else if (guardians(); as list) {
                @if (list.length === 0) {
                  <p class="py-6 text-center text-ink-700" data-testid="guardians-empty">
                    {{ 'patients.detail.guardians.empty' | transloco }}
                  </p>
                } @else {
                  <ul class="grid gap-4 lg:grid-cols-2" data-testid="guardians-active">
                    @for (g of activeGuardians(); track g.guardianId) {
                      <ng-container *ngTemplateOutlet="guardianCard; context: { $implicit: g }" />
                    }
                  </ul>
                  @if (endedGuardians().length) {
                    <h3 class="mt-6 mb-3 text-base font-semibold text-forest-800">
                      {{ 'patients.detail.guardians.history' | transloco }}
                    </h3>
                    <ul class="grid gap-4 lg:grid-cols-2" data-testid="guardians-ended">
                      @for (g of endedGuardians(); track g.guardianId) {
                        <ng-container *ngTemplateOutlet="guardianCard; context: { $implicit: g }" />
                      }
                    </ul>
                  }
                }
              } @else {
                <clg-progress-bar />
              }
            }
            @case ('coverage') {
              @if (coveragesFailed()) {
                <div
                  class="flex flex-col items-start gap-3"
                  role="alert"
                  data-testid="coverages-failed"
                >
                  <p class="text-ink-700">
                    {{ 'patients.detail.coverage.loadFailed' | transloco }}
                  </p>
                  <button clgButton type="button" (click)="loadCoverages()">
                    {{ 'patients.detail.guardians.retry' | transloco }}
                  </button>
                </div>
              } @else if (coverages(); as list) {
                @if (list.length === 0) {
                  <p class="py-6 text-center text-ink-700" data-testid="coverages-empty">
                    {{ 'patients.register.coverage.selfPay' | transloco }}
                  </p>
                } @else {
                  <ul class="grid gap-4 lg:grid-cols-2" data-testid="coverages-active">
                    @for (c of activeCoverages(); track c.id) {
                      <ng-container *ngTemplateOutlet="coverageCard; context: { $implicit: c }" />
                    }
                  </ul>
                  @if (endedCoverages().length) {
                    <h3 class="mt-6 mb-3 text-base font-semibold text-forest-800">
                      {{ 'patients.detail.coverage.history' | transloco }}
                    </h3>
                    <ul class="grid gap-4 lg:grid-cols-2" data-testid="coverages-ended">
                      @for (c of endedCoverages(); track c.id) {
                        <ng-container *ngTemplateOutlet="coverageCard; context: { $implicit: c }" />
                      }
                    </ul>
                  }
                }
              } @else {
                <clg-progress-bar />
              }
            }
            @default {
              <p class="py-6 text-center text-ink-700" data-testid="later">
                {{ 'patients.detail.later' | transloco }}
              </p>
            }
          }
        </div>
      } @else if (loading()) {
        <div class="flex flex-col gap-6" aria-hidden="true" data-testid="patient-skeleton">
          <div class="flex flex-col gap-2 border-s-4 border-ink-200 ps-4">
            <div class="h-3 w-20 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"></div>
            <div class="h-7 w-64 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"></div>
            <div class="h-3 w-48 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"></div>
          </div>
          <div class="h-11 border-b border-ink-200"></div>
          <div
            class="grid gap-4 rounded-lg border border-ink-200 bg-surface p-6 shadow-sm sm:grid-cols-2 xl:grid-cols-3"
          >
            @for (field of [1, 2, 3, 4, 5, 6]; track field) {
              <div class="flex flex-col gap-2">
                <div
                  class="h-3 w-24 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                ></div>
                <div
                  class="h-4 w-40 animate-pulse rounded bg-ink-100 motion-reduce:animate-none"
                ></div>
              </div>
            }
          </div>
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
  /** The header menu opens under its button, aligned to the end edge. */
  protected readonly menuPosition: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
  ];
  protected readonly tab = signal<PatientTab>('demographics');
  protected readonly patient = signal<PatientDetail | null>(null);
  protected readonly loading = signal(false);
  protected readonly notFound = signal(false);
  protected readonly busy = signal(false);
  /** Full IDs while revealed; in this signal only, cleared after REVEAL_MS. */
  protected readonly identity = signal<PatientIdentity | null>(null);
  protected readonly revealing = signal(false);
  private revealTimer: ReturnType<typeof setTimeout> | null = null;
  /** GET …/guardians, loaded when the Guardians tab is first opened (each read is audited). */
  protected readonly guardians = signal<GuardianView[] | null>(null);
  protected readonly guardiansFailed = signal(false);
  private guardiansLoading = false;
  protected readonly activeGuardians = computed(() =>
    (this.guardians() ?? [])
      .filter((g) => g.active)
      .sort((a, b) => Number(b.primary) - Number(a.primary)),
  );
  protected readonly endedGuardians = computed(() =>
    (this.guardians() ?? []).filter((g) => !g.active),
  );
  /** GET …/coverages, loaded when the Coverage tab is first opened (each read is audited). */
  protected readonly coverages = signal<CoverageView[] | null>(null);
  protected readonly coveragesFailed = signal(false);
  private coveragesLoading = false;
  protected readonly activeCoverages = computed(() =>
    (this.coverages() ?? [])
      .filter((c) => c.active)
      .sort((a, b) => Number(b.primary) - Number(a.primary)),
  );
  protected readonly endedCoverages = computed(() =>
    (this.coverages() ?? []).filter((c) => !c.active),
  );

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

  protected readonly demographics = computed((): DemographicRow[] => {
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
      {
        key: 'patients.fields.nameAr',
        value: p.fullNameAr,
        ltr: false,
        translate: false,
        group: 'personal',
      },
      {
        key: 'patients.register.personal.nameEn',
        value: p.fullNameEn,
        ltr: true,
        translate: false,
        group: 'personal',
      },
      {
        key: 'patients.register.personal.gender',
        value: this.genderText(p),
        ltr: false,
        translate: true,
        group: 'personal',
      },
      {
        key: 'patients.register.personal.dateOfBirth',
        value: p.dateOfBirth,
        ltr: true,
        translate: false,
        group: 'personal',
        age: p.dateOfBirth ? ageOn(p.dateOfBirth, cairoToday()) : null,
      },
      {
        key: 'patients.register.identity.nationality',
        value: label(nationality) ?? p.nationalityCode,
        ltr: false,
        translate: false,
        group: 'personal',
      },
      {
        key: 'patients.fields.mobile',
        value: p.mobile,
        ltr: true,
        translate: false,
        group: 'contact',
        tel: true,
      },
      {
        key: 'patients.register.contact.governorate',
        value: label(governorate) ?? p.address?.governorateCode ?? null,
        ltr: false,
        translate: false,
        group: 'contact',
      },
      {
        key: 'patients.detail.city',
        value: p.address?.city ?? null,
        ltr: false,
        translate: false,
        group: 'contact',
      },
      {
        key: 'patients.detail.address',
        value: p.address?.address ?? null,
        ltr: false,
        translate: false,
        group: 'contact',
      },
      {
        key: 'patients.detail.occupation',
        value: p.occupation,
        ltr: false,
        translate: false,
        group: 'personal',
      },
    ];
  });
  protected readonly demographicGroups = computed(() => {
    const rows = this.demographics();
    return DEMOGRAPHIC_GROUPS.map((group) => ({
      ...group,
      rows: rows.filter((row) => row.group === group.key),
    }));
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
    if (key === 'guardians' && this.guardians() === null && !this.guardiansFailed()) {
      this.loadGuardians();
    }
    if (key === 'coverage' && this.coverages() === null && !this.coveragesFailed()) {
      this.loadCoverages();
    }
  }

  protected loadCoverages(): void {
    if (this.coveragesLoading) {
      return;
    }
    this.coveragesLoading = true;
    this.coveragesFailed.set(false);
    this.api
      .coverages(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.coveragesLoading = false;
          this.coverages.set(list ?? []);
        },
        error: (error: unknown) => {
          this.coveragesLoading = false;
          this.coveragesFailed.set(true);
          this.errors.handle(error, { inline: true });
        },
      });
  }

  /** The insurance company's name in the interface language; never its ID. */
  protected payerName(c: CoverageView): string {
    return (this.ar() ? c.payerNameAr : c.payerNameEn) ?? c.payerNameAr ?? c.payerNameEn ?? '—';
  }

  protected loadGuardians(): void {
    if (this.guardiansLoading) {
      return;
    }
    this.guardiansLoading = true;
    this.guardiansFailed.set(false);
    this.api
      .guardians(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.guardiansLoading = false;
          this.guardians.set(list ?? []);
        },
        error: (error: unknown) => {
          this.guardiansLoading = false;
          this.guardiansFailed.set(true);
          this.errors.handle(error, { inline: true });
        },
      });
  }

  protected guardianName(g: GuardianView): string {
    return (this.ar() ? g.fullNameAr : g.fullNameEn) ?? g.fullNameAr ?? g.fullNameEn ?? '—';
  }

  protected guardianOtherName(g: GuardianView): string | null {
    const other = this.ar() ? g.fullNameEn : g.fullNameAr;
    return other && other !== this.guardianName(g) ? other : null;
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
    this.selectTab(next);
    // Search the whole tab list: the key was pressed on a tab, which does not contain the others.
    (event.currentTarget as HTMLElement)
      .closest('[role="tablist"]')
      ?.querySelector<HTMLElement>(`#tab-${next}`)
      ?.focus();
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
    this.guardians.set(null);
    this.guardiansFailed.set(false);
    this.coverages.set(null);
    this.coveragesFailed.set(false);
    this.loading.set(true);
    this.notFound.set(false);
    this.api
      .get(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (patient) => {
          this.loading.set(false);
          this.patient.set(patient);
          if (this.tab() === 'guardians') {
            this.loadGuardians();
          }
          if (this.tab() === 'coverage') {
            this.loadCoverages();
          }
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
