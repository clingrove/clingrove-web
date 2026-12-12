import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { problemDetailsOf } from '@clingrove/ui';
import { firstValueFrom, forkJoin } from 'rxjs';

import { IntakeApi, Outcome, ReferenceList, ReferenceOption, ResolvedCenter } from './intake-api';
import { CONSENT_TEXT_VERSION, MAX_PEOPLE, SubmissionRequest, Who } from './intake.models';
import { PersonForm } from './person-form';
import { solutionPayload, solveChallenge } from './pow';
import { collapse } from './rules';

/** The pages of the check-in flow (LLD-PAT-02 §2, §5). */
export type Phase = 'loading' | 'welcome' | 'who' | 'person' | 'consent' | 'result' | 'desk';

/** Why the patient is sent to the desk: invalid / old QR, expired session, limit reached. */
export type DeskReason = 'token' | 'expired' | 'limit';

export interface PersonResult {
  nameAr: string;
  result: Outcome;
  mrn: string | null;
}

export type References = Record<ReferenceList, ReferenceOption[]>;

const NO_REFERENCES: References = {
  governorates: [],
  nationalities: [],
  payers: [],
  'referral-sources': [],
};

/** Attempts at the CAPTCHA before giving up (a challenge can expire while the phone sleeps). */
const CAPTCHA_ATTEMPTS = 2;

/**
 * State of one check-in visit, provided by the check-in page. Everything — the session token,
 * the forms and the results — lives in memory only and is gone when the page closes; nothing is
 * written to localStorage, sessionStorage or cookies.
 */
@Injectable()
export class IntakeStore {
  private readonly api = inject(IntakeApi);

  /** The session token (30 min); in memory only, never stored or logged. */
  private sessionToken: string | null = null;
  private centerToken = '';
  private destroyed = false;

  readonly phase = signal<Phase>('loading');
  readonly deskReason = signal<DeskReason>('token');
  readonly center = signal<ResolvedCenter | null>(null);
  /** True once the invisible CAPTCHA is solved and the session is open. */
  readonly sessionReady = signal(false);
  readonly references = signal<References>(NO_REFERENCES);

  readonly who = signal<Who>('ME');
  readonly people = signal<PersonForm[]>([]);
  readonly index = signal(0);
  readonly current = computed(() => this.people()[this.index()] ?? null);
  readonly canAddChild = computed(
    () => this.who() === 'CHILDREN' && this.people().length < MAX_PEOPLE,
  );

  readonly consent = new FormControl(false, {
    nonNullable: true,
    validators: Validators.requiredTrue,
  });
  readonly submitting = signal(false);
  /** A failure the patient can retry (network, server); translation key. */
  readonly submitError = signal<string | null>(null);
  readonly results = signal<PersonResult[]>([]);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.clear();
    });
  }

  /** A: resolves the QR's center, then solves the CAPTCHA and opens the session (§2 steps 1–2). */
  async start(centerToken: string): Promise<void> {
    this.centerToken = centerToken;
    this.phase.set('loading');
    try {
      this.center.set(await firstValueFrom(this.api.resolve(centerToken)));
    } catch (error) {
      this.toDesk(error, 'token');
      return;
    }
    this.phase.set('welcome');
    await this.openSession();
  }

  /** B: who is registering (§2 step 3). */
  choose(who: Who): void {
    if (!this.sessionReady()) {
      return;
    }
    this.who.set(who);
    this.people.set([new PersonForm()]);
    this.index.set(0);
    this.phase.set('person');
  }

  /** C: next from a person's form; false when the form has errors. */
  next(): boolean {
    const person = this.current();
    if (!person?.validate()) {
      return false;
    }
    if (this.index() < this.people().length - 1) {
      this.index.update((i) => i + 1);
    } else {
      this.phase.set('consent');
    }
    return true;
  }

  /** Guardian path: another child, with the previous child's contact and guardian filled in. */
  addChild(): boolean {
    const person = this.current();
    if (!this.canAddChild() || !person?.validate()) {
      return false;
    }
    const child = new PersonForm();
    child.copyFamilyFrom(this.people()[this.people().length - 1]);
    this.people.update((list) => [...list, child]);
    this.index.set(this.people().length - 1);
    return true;
  }

  removePerson(index: number): void {
    if (this.people().length <= 1) {
      return;
    }
    this.people.update((list) => list.filter((_, i) => i !== index));
    this.index.set(Math.min(this.index(), this.people().length - 1));
  }

  back(): void {
    switch (this.phase()) {
      case 'consent':
        this.index.set(this.people().length - 1);
        this.phase.set('person');
        break;
      case 'person':
        if (this.index() > 0) {
          this.index.update((i) => i - 1);
        } else {
          this.phase.set('who');
        }
        break;
      case 'who':
        this.phase.set('welcome');
        break;
    }
  }

  /** C: sends every form with the consent (§2 step 5) and shows the result per person. */
  async submit(): Promise<void> {
    this.consent.markAsTouched();
    if (!this.consent.value || this.submitting() || !this.sessionToken) {
      return;
    }
    const firstInvalid = this.people().findIndex((p) => !p.validate());
    if (firstInvalid >= 0) {
      this.index.set(firstInvalid);
      this.phase.set('person');
      return;
    }
    const body: SubmissionRequest = {
      patients: this.people().map((p) => p.toInput()),
      consent: { granted: true, textVersion: CONSENT_TEXT_VERSION },
    };
    this.submitting.set(true);
    this.submitError.set(null);
    try {
      const submitted = await firstValueFrom(this.api.submit(this.sessionToken, body));
      this.results.set(
        submitted.results.map((r, i) => ({
          nameAr: body.patients[i]?.nameAr ?? '',
          result: r.result,
          // GO_TO_DESK carries nothing, whatever the server sent (R-14).
          mrn: r.result === 'REGISTERED' ? r.mrn : null,
        })),
      );
      this.clearForms();
      this.phase.set('result');
    } catch (error) {
      this.onSubmitError(error);
    } finally {
      this.submitting.set(false);
    }
  }

  /** English suggestion for an Arabic name (§2 step 4); null when there is none. */
  async suggestName(nameAr: string): Promise<string | null> {
    const name = collapse(nameAr);
    if (!this.sessionToken || name === '') {
      return null;
    }
    try {
      const { nameEn } = await firstValueFrom(this.api.transliterate(this.sessionToken, name));
      return nameEn || null;
    } catch {
      return null; // only a suggestion: the patient types the English name instead
    }
  }

  /** After the result: forget everything and start a new visit on this phone. */
  async finish(): Promise<void> {
    this.clear();
    this.results.set([]);
    this.phase.set('welcome');
    await this.openSession();
  }

  private async openSession(): Promise<void> {
    this.sessionReady.set(false);
    this.sessionToken = null;
    for (let attempt = 1; attempt <= CAPTCHA_ATTEMPTS; attempt++) {
      try {
        const challenge = await firstValueFrom(this.api.captcha());
        const number = await solveChallenge(challenge, () => this.destroyed);
        if (this.destroyed) {
          return;
        }
        if (number === null) {
          continue;
        }
        const opened = await firstValueFrom(
          this.api.openSession(this.centerToken, solutionPayload(challenge, number)),
        );
        this.sessionToken = opened.sessionToken;
        break;
      } catch (error) {
        const code = codeOf(error);
        if (code === 'intake.captcha-invalid' && attempt < CAPTCHA_ATTEMPTS) {
          continue;
        }
        this.toDesk(error, code === 'intake.captcha-invalid' ? 'expired' : 'token');
        return;
      }
    }
    if (!this.sessionToken) {
      this.goToDesk('expired');
      return;
    }
    await this.loadReferences(this.sessionToken);
  }

  private async loadReferences(session: string): Promise<void> {
    try {
      const [governorates, nationalities, payers, referralSources] = await firstValueFrom(
        forkJoin([
          this.api.reference(session, 'governorates'),
          this.api.reference(session, 'nationalities'),
          this.api.reference(session, 'payers'),
          this.api.reference(session, 'referral-sources'),
        ]),
      );
      this.references.set({
        governorates,
        nationalities,
        payers,
        'referral-sources': referralSources,
      });
      this.sessionReady.set(true);
    } catch (error) {
      this.toDesk(error, 'expired');
    }
  }

  private onSubmitError(error: unknown): void {
    const problem = error instanceof HttpErrorResponse ? problemDetailsOf(error) : null;
    if (problem?.status === 400 && problem.errors?.length) {
      // Field errors are shown on the forms (FormErrorsService): open the first one.
      const fields = problem.errors.map((e) => e.field);
      const person = fields
        .map((f) => /^patients\[(\d+)\]/.exec(f)?.[1])
        .find((i) => i !== undefined);
      if (person !== undefined && Number(person) < this.people().length) {
        this.people()[Number(person)].form.markAllAsTouched();
        this.index.set(Number(person));
        this.phase.set('person');
      } else {
        this.submitError.set('intake.consent.invalid');
      }
      return;
    }
    const code = problem?.code;
    if (
      code === 'intake.token-invalid' ||
      code === 'intake.session-expired' ||
      code === 'intake.session-full' ||
      code === 'intake.rate-limited' ||
      problem?.status === 401 ||
      problem?.status === 429
    ) {
      this.toDesk(error, 'expired');
      return;
    }
    this.submitError.set(problem?.status === 0 ? 'intake.errors.network' : 'intake.errors.server');
  }

  /** "Ask the desk" for a failed call; the reason follows the error code when there is one. */
  private toDesk(error: unknown, fallback: DeskReason): void {
    const problem = error instanceof HttpErrorResponse ? problemDetailsOf(error) : null;
    switch (problem?.code) {
      case 'intake.token-invalid':
        this.goToDesk('token');
        return;
      case 'intake.session-expired':
        this.goToDesk('expired');
        return;
      case 'intake.rate-limited':
      case 'intake.session-full':
        this.goToDesk('limit');
        return;
    }
    this.goToDesk(problem?.status === 429 ? 'limit' : fallback);
  }

  private goToDesk(reason: DeskReason): void {
    this.clear();
    this.deskReason.set(reason);
    this.phase.set('desk');
  }

  private clearForms(): void {
    this.people.set([]);
    this.index.set(0);
    this.consent.reset(false);
    this.submitError.set(null);
  }

  /** Drops the session and every form from memory. */
  private clear(): void {
    this.sessionToken = null;
    this.sessionReady.set(false);
    this.clearForms();
  }
}

function codeOf(error: unknown): string | undefined {
  return error instanceof HttpErrorResponse ? problemDetailsOf(error).code : undefined;
}
