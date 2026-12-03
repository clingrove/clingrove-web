import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  Language,
  directionOf,
  isLanguage,
} from './languages';

/** Switches the active language and keeps <html lang dir> in sync with it. */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);

  private readonly current = signal<Language>(DEFAULT_LANGUAGE);
  readonly language = this.current.asReadonly();
  readonly direction = computed(() => directionOf(this.current()));

  /** Applies the stored language, or the default one. */
  init(): void {
    this.use(this.readStored() ?? DEFAULT_LANGUAGE, false);
  }

  use(lang: Language, remember = true): void {
    this.current.set(lang);
    this.transloco.setActiveLang(lang);
    const html = this.document.documentElement;
    html.lang = lang;
    html.dir = directionOf(lang);
    if (remember) {
      this.store(lang);
    }
  }

  /**
   * Uses a preferred language (e.g. the "locale" claim of the login token) unless the user has
   * already chosen one in this browser. Not stored, so an explicit choice still wins later.
   */
  usePreferred(lang: unknown): void {
    if (isLanguage(lang) && this.readStored() === null) {
      this.use(lang, false);
    }
  }

  toggle(): void {
    this.use(this.current() === 'ar' ? 'en' : 'ar');
  }

  private get storage(): Storage | null {
    try {
      return this.document.defaultView?.localStorage ?? null;
    } catch {
      return null;
    }
  }

  private readStored(): Language | null {
    const value = this.storage?.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(value) ? value : null;
  }

  private store(lang: Language): void {
    try {
      this.storage?.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Storage unavailable (private mode, quota): the choice only lasts this session.
    }
  }
}
