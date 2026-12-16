import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  inject,
  input,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import { ClgAlert, ClgButton, ClgControlErrorPipe } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { AskDesk } from './ask-desk';
import { IntakeFrame } from './intake-frame';
import { MAX_PEOPLE } from './intake.models';
import { IntakeStore } from './intake.store';
import { PersonFormView } from './person-form-view';

/**
 * Self check-in (LLD-PAT-02 §2, §5), route /c/{centerToken}: Welcome (center name, invisible
 * CAPTCHA) → Who (me / my children) → a form per person → Consent → Result per person (MRN or
 * "Please go to the desk", never why). Any token, session or limit problem → "Ask the desk".
 */
@Component({
  selector: 'app-check-in-page',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgAlert,
    ClgButton,
    ClgControlErrorPipe,
    IntakeFrame,
    AskDesk,
    PersonFormView,
  ],
  providers: [IntakeStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-intake-frame>
      @switch (store.phase()) {
        @case ('loading') {
          <p class="flex items-center gap-2 text-ink-600" role="status" data-testid="loading">
            <span
              class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none text-forest-700"
              aria-hidden="true"
            ></span>
            {{ 'intake.loading' | transloco }}
          </p>
        }

        @case ('welcome') {
          <section class="flex flex-col gap-4" data-testid="welcome">
            <div
              class="flex items-center gap-4 rounded-lg border border-ink-200 bg-surface p-4 shadow-sm"
            >
              <span
                class="flex size-11 shrink-0 items-center justify-center rounded-full bg-forest-50 text-forest-700"
              >
                <svg
                  class="size-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d="M3.75 21h16.5M5.25 21V6.75L12 3l6.75 3.75V21M9.75 21v-4.5h4.5V21M12 7.5v4.5M9.75 9.75h4.5"
                  />
                </svg>
              </span>
              <div class="flex min-w-0 flex-col gap-0.5">
                <p class="text-sm text-ink-600">{{ 'intake.welcome.at' | transloco }}</p>
                <h1 class="font-display text-2xl text-forest-800" data-testid="center-name">
                  {{ centerName() }}
                </h1>
              </div>
            </div>
            <p class="text-ink-700">{{ 'intake.welcome.intro' | transloco }}</p>
            <button
              clgButton
              variant="primary"
              type="button"
              data-testid="start"
              [disabled]="!store.sessionReady()"
              [attr.aria-busy]="!store.sessionReady()"
              (click)="store.phase.set('who')"
            >
              @if (!store.sessionReady()) {
                <span
                  class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
                  aria-hidden="true"
                ></span>
              }
              {{
                (store.sessionReady() ? 'intake.welcome.start' : 'intake.welcome.preparing')
                  | transloco
              }}
            </button>
          </section>
        }

        @case ('who') {
          <section class="flex flex-col gap-4" data-testid="who">
            <div class="flex flex-col gap-1">
              <p
                class="text-xs font-semibold tracking-wider text-grove-700 uppercase"
                data-testid="step"
              >
                {{ 'intake.step' | transloco: { n: 1 } }}
              </p>
              <h1 class="font-display text-2xl text-forest-800">
                {{ 'intake.who.title' | transloco }}
              </h1>
            </div>
            <button
              type="button"
              class="flex w-full items-center gap-4 rounded-lg border border-ink-200 bg-surface p-4 text-start shadow-sm transition-colors hover:border-forest-300 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700"
              data-testid="who-me"
              (click)="store.choose('ME')"
            >
              <span
                class="flex size-11 shrink-0 items-center justify-center rounded-full bg-forest-50 text-forest-700"
              >
                <svg
                  class="size-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d="M15.75 7.5a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.5 20.25a7.5 7.5 0 0 1 15 0"
                  />
                </svg>
              </span>
              <span class="flex-1 font-semibold text-ink-900">{{
                'intake.who.me' | transloco
              }}</span>
              <svg
                class="size-5 shrink-0 text-ink-400 rtl:-scale-x-100"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fill-rule="evenodd"
                  d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
                  clip-rule="evenodd"
                />
              </svg>
            </button>
            <button
              type="button"
              class="flex w-full items-center gap-4 rounded-lg border border-ink-200 bg-surface p-4 text-start shadow-sm transition-colors hover:border-forest-300 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700"
              data-testid="who-children"
              (click)="store.choose('CHILDREN')"
            >
              <span
                class="flex size-11 shrink-0 items-center justify-center rounded-full bg-forest-50 text-forest-700"
              >
                <svg
                  class="size-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d="M11.25 7.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM2.25 19.5a6 6 0 0 1 12 0M19.5 10.5a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0ZM15.75 15.4a4.5 4.5 0 0 1 6 4.1"
                  />
                </svg>
              </span>
              <span class="flex-1 font-semibold text-ink-900">
                {{ 'intake.who.children' | transloco: { max: maxPeople } }}
              </span>
              <svg
                class="size-5 shrink-0 text-ink-400 rtl:-scale-x-100"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fill-rule="evenodd"
                  d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
                  clip-rule="evenodd"
                />
              </svg>
            </button>
            <button
              clgButton
              variant="ghost"
              type="button"
              data-testid="back"
              (click)="store.back()"
            >
              {{ 'intake.back' | transloco }}
            </button>
          </section>
        }

        @case ('person') {
          @if (store.current(); as person) {
            <section
              class="flex flex-col gap-4"
              data-testid="person"
              [attr.data-index]="store.index()"
            >
              <div class="flex flex-col gap-1">
                <p
                  class="text-xs font-semibold tracking-wider text-grove-700 uppercase"
                  data-testid="step"
                >
                  {{ 'intake.step' | transloco: { n: 2 } }}
                </p>
                <div class="flex items-center justify-between gap-2">
                  <h1 class="font-display text-2xl text-forest-800">
                    @if (store.who() === 'CHILDREN') {
                      {{ 'intake.person.child' | transloco: { n: store.index() + 1 } }}
                    } @else {
                      {{ 'intake.person.me' | transloco }}
                    }
                  </h1>
                  @if (store.people().length > 1) {
                    <button
                      clgButton
                      variant="danger-ghost"
                      type="button"
                      data-testid="remove-person"
                      (click)="store.removePerson(store.index())"
                    >
                      <svg
                        class="size-4"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path
                          d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5 5.5l.75 10.5a1 1 0 0 0 1 .93h6.5a1 1 0 0 0 1-.93L15 5.5M8.5 9v4.5M11.5 9v4.5"
                        />
                      </svg>
                      {{ 'intake.person.remove' | transloco }}
                    </button>
                  }
                </div>
                @if (store.people().length > 1) {
                  <p class="text-sm text-ink-600" data-testid="person-count">
                    {{
                      'intake.person.count'
                        | transloco: { n: store.index() + 1, total: store.people().length }
                    }}
                  </p>
                }
              </div>
              <app-person-form [person]="person" [index]="store.index()" [who]="store.who()" />
              <div class="flex flex-col gap-2">
                <!-- After Next (which marks every field), or once the optional last section was
                     used, say that fields above still need fixing: the patient is at the bottom. -->
                @if (person.form.invalid && person.extra.touched) {
                  <clg-alert data-testid="form-invalid">
                    {{ 'errors.common.validation-failed' | transloco }}
                  </clg-alert>
                }
                @if (store.canAddChild() && store.index() === store.people().length - 1) {
                  <button
                    clgButton
                    type="button"
                    data-testid="add-child"
                    (click)="store.addChild()"
                  >
                    <svg
                      class="size-4"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M10 4.5v11M4.5 10h11" />
                    </svg>
                    {{ 'intake.person.addChild' | transloco }}
                  </button>
                }
                <button
                  clgButton
                  variant="primary"
                  type="button"
                  data-testid="next"
                  (click)="next()"
                >
                  {{ 'intake.next' | transloco }}
                </button>
                <button
                  clgButton
                  variant="ghost"
                  type="button"
                  data-testid="back"
                  (click)="store.back()"
                >
                  {{ 'intake.back' | transloco }}
                </button>
              </div>
            </section>
          }
        }

        @case ('consent') {
          <section class="flex flex-col gap-4" data-testid="consent">
            <div class="flex flex-col gap-1">
              <p
                class="text-xs font-semibold tracking-wider text-grove-700 uppercase"
                data-testid="step"
              >
                {{ 'intake.step' | transloco: { n: 3 } }}
              </p>
              <h1 class="font-display text-2xl text-forest-800">
                {{ 'intake.consent.title' | transloco }}
              </h1>
            </div>
            @if (store.who() === 'CHILDREN') {
              <p class="text-sm text-ink-600">{{ 'intake.consent.byGuardian' | transloco }}</p>
            }
            <p
              class="rounded-lg border border-ink-200 bg-surface p-4 text-sm leading-relaxed shadow-sm"
              data-testid="consent-text"
            >
              {{ 'intake.consent.text' | transloco }}
            </p>
            <label
              class="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-ink-200 bg-surface px-4 py-3 text-ink-900 transition-colors hover:bg-ink-50 has-checked:border-forest-300 has-checked:bg-forest-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-forest-700"
            >
              <input
                type="checkbox"
                class="mt-0.5 size-5 shrink-0 accent-forest-700 focus-visible:outline-none"
                data-testid="consent-check"
                [formControl]="store.consent"
              />
              <span>{{ 'intake.consent.agree' | transloco }}</span>
            </label>
            @if (store.consent | clgControlError; as error) {
              <p
                class="flex items-start gap-1.5 text-sm text-danger-700"
                data-testid="consent-error"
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
                {{ 'errors.patient.consent-required' | transloco }}
              </p>
            }
            @if (store.submitError(); as key) {
              <div role="alert">
                <clg-alert tone="warning" data-testid="submit-error">{{
                  key | transloco
                }}</clg-alert>
              </div>
            }
            <button
              clgButton
              variant="primary"
              type="button"
              data-testid="submit"
              [disabled]="store.submitting()"
              [attr.aria-busy]="store.submitting()"
              (click)="store.submit()"
            >
              @if (store.submitting()) {
                <span
                  class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
                  aria-hidden="true"
                ></span>
              }
              {{
                (store.submitting() ? 'intake.consent.sending' : 'intake.consent.submit')
                  | transloco
              }}
            </button>
            <button
              clgButton
              variant="ghost"
              type="button"
              data-testid="back"
              [disabled]="store.submitting()"
              (click)="store.back()"
            >
              {{ 'intake.back' | transloco }}
            </button>
          </section>
        }

        @case ('result') {
          <section class="flex flex-col gap-4" data-testid="result">
            <h1 class="font-display text-2xl text-forest-800">
              {{ 'intake.result.title' | transloco }}
            </h1>
            @for (r of store.results(); track $index) {
              @if (r.result === 'REGISTERED') {
                <div
                  class="flex flex-col items-center gap-2 rounded-lg border border-forest-200 bg-surface px-4 py-6 text-center shadow-sm"
                  data-testid="result-registered"
                >
                  <span
                    class="flex size-12 items-center justify-center rounded-full bg-forest-50 text-forest-700"
                    aria-hidden="true"
                  >
                    <svg class="size-7" viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fill-rule="evenodd"
                        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                        clip-rule="evenodd"
                      />
                    </svg>
                  </span>
                  <p class="font-semibold" lang="ar" dir="rtl">{{ r.nameAr }}</p>
                  <p class="text-sm text-ink-700">{{ 'intake.result.registered' | transloco }}</p>
                  <p
                    class="rounded-md bg-forest-50 px-4 py-2 font-display text-3xl tracking-wider text-forest-800 tabular-nums"
                    dir="ltr"
                    data-testid="mrn"
                  >
                    {{ r.mrn }}
                  </p>
                </div>
              } @else {
                <div
                  class="flex items-center gap-3 rounded-lg border border-gold-300 bg-gold-50 px-4 py-4"
                  data-testid="result-desk"
                >
                  <span
                    class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-gold-700"
                    aria-hidden="true"
                  >
                    <svg
                      class="size-6"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 13.5h18M4.5 13.5V19.5h15v-6M8.25 13.5V9a3.75 3.75 0 0 1 7.5 0v4.5"
                      />
                    </svg>
                  </span>
                  <div class="flex min-w-0 flex-col gap-0.5">
                    <p class="font-semibold" lang="ar" dir="rtl">{{ r.nameAr }}</p>
                    <p class="text-ink-900">{{ 'intake.result.goToDesk' | transloco }}</p>
                  </div>
                </div>
              }
            }
            <button clgButton type="button" data-testid="finish" (click)="store.finish()">
              {{ 'intake.result.finish' | transloco }}
            </button>
          </section>
        }

        @case ('desk') {
          <app-ask-desk [reason]="store.deskReason()" />
        }
      }
    </app-intake-frame>
  `,
})
export class CheckInPage implements OnInit {
  protected readonly store = inject(IntakeStore);
  private readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Route param: the QR's center token. */
  readonly centerToken = input('');

  protected readonly maxPeople = MAX_PEOPLE;

  ngOnInit(): void {
    void this.store.start(this.centerToken());
  }

  /**
   * Next from a person's form. When fields still need fixing, the patient is at the bottom of a
   * long form: move focus to the first field marked invalid and bring it to the middle of the
   * screen (no smooth scrolling when the phone asks for reduced motion).
   */
  protected next(): void {
    if (this.store.next()) {
      return;
    }
    afterNextRender(
      () => {
        const field = this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]');
        if (!field) {
          return;
        }
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        field.focus({ preventScroll: true });
        field.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      },
      { injector: this.injector },
    );
  }

  protected centerName(): string {
    const center = this.store.center();
    if (!center) {
      return '';
    }
    return this.language.language() === 'ar' ? center.nameAr : center.nameEn;
  }
}
