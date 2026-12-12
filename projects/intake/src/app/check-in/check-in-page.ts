import { ChangeDetectionStrategy, Component, OnInit, inject, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { LanguageService } from '@clingrove/i18n';
import { ClgButton, ClgControlErrorPipe } from '@clingrove/ui';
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
          <p class="text-ink-600" role="status" data-testid="loading">
            {{ 'intake.loading' | transloco }}
          </p>
        }

        @case ('welcome') {
          <section class="flex flex-col gap-4" data-testid="welcome">
            <p class="text-sm text-ink-600">{{ 'intake.welcome.at' | transloco }}</p>
            <h1 class="font-display text-2xl text-forest-800" data-testid="center-name">
              {{ centerName() }}
            </h1>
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
              {{
                (store.sessionReady() ? 'intake.welcome.start' : 'intake.welcome.preparing')
                  | transloco
              }}
            </button>
          </section>
        }

        @case ('who') {
          <section class="flex flex-col gap-4" data-testid="who">
            <h1 class="font-display text-2xl text-forest-800">
              {{ 'intake.who.title' | transloco }}
            </h1>
            <button
              clgButton
              variant="primary"
              type="button"
              data-testid="who-me"
              (click)="store.choose('ME')"
            >
              {{ 'intake.who.me' | transloco }}
            </button>
            <button
              clgButton
              type="button"
              data-testid="who-children"
              (click)="store.choose('CHILDREN')"
            >
              {{ 'intake.who.children' | transloco: { max: maxPeople } }}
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
                    variant="ghost"
                    type="button"
                    data-testid="remove-person"
                    (click)="store.removePerson(store.index())"
                  >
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
              <app-person-form [person]="person" [index]="store.index()" [who]="store.who()" />
              <div class="flex flex-col gap-2">
                @if (store.canAddChild() && store.index() === store.people().length - 1) {
                  <button
                    clgButton
                    type="button"
                    data-testid="add-child"
                    (click)="store.addChild()"
                  >
                    {{ 'intake.person.addChild' | transloco }}
                  </button>
                }
                <button
                  clgButton
                  variant="primary"
                  type="button"
                  data-testid="next"
                  (click)="store.next()"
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
            <h1 class="font-display text-2xl text-forest-800">
              {{ 'intake.consent.title' | transloco }}
            </h1>
            @if (store.who() === 'CHILDREN') {
              <p class="text-sm text-ink-600">{{ 'intake.consent.byGuardian' | transloco }}</p>
            }
            <p
              class="rounded-md border border-ink-200 bg-surface p-3 text-sm leading-relaxed"
              data-testid="consent-text"
            >
              {{ 'intake.consent.text' | transloco }}
            </p>
            <label class="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                class="mt-1"
                data-testid="consent-check"
                [formControl]="store.consent"
              />
              {{ 'intake.consent.agree' | transloco }}
            </label>
            @if (store.consent | clgControlError; as error) {
              <p class="text-xs text-danger-700" data-testid="consent-error">
                {{ 'errors.patient.consent-required' | transloco }}
              </p>
            }
            @if (store.submitError(); as key) {
              <p
                class="rounded-md border-s-4 border-gold-500 bg-gold-50 px-3 py-2 text-sm"
                role="alert"
                data-testid="submit-error"
              >
                {{ key | transloco }}
              </p>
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
                  class="flex flex-col gap-1 rounded-md border-s-4 border-grove-600 bg-forest-50 px-4 py-3"
                  data-testid="result-registered"
                >
                  <p class="font-semibold" lang="ar" dir="rtl">{{ r.nameAr }}</p>
                  <p class="text-sm text-ink-700">{{ 'intake.result.registered' | transloco }}</p>
                  <p
                    class="font-display text-3xl tracking-wider text-forest-800"
                    dir="ltr"
                    data-testid="mrn"
                  >
                    {{ r.mrn }}
                  </p>
                </div>
              } @else {
                <div
                  class="flex flex-col gap-1 rounded-md border-s-4 border-gold-500 bg-gold-50 px-4 py-3"
                  data-testid="result-desk"
                >
                  <p class="font-semibold" lang="ar" dir="rtl">{{ r.nameAr }}</p>
                  <p class="text-ink-900">{{ 'intake.result.goToDesk' | transloco }}</p>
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

  /** Route param: the QR's center token. */
  readonly centerToken = input('');

  protected readonly maxPeople = MAX_PEOPLE;

  ngOnInit(): void {
    void this.store.start(this.centerToken());
  }

  protected centerName(): string {
    const center = this.store.center();
    if (!center) {
      return '';
    }
    return this.language.language() === 'ar' ? center.nameAr : center.nameEn;
  }
}
