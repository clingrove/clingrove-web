import { Location } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { Observable, firstValueFrom } from 'rxjs';

import {
  ClingroveUser,
  TokenClaims,
  centerIdsFromClaims,
  rolesFromClaims,
  userFromClaims,
} from './claims';

/** sessionStorage key for the in-app address to open once the login redirect completes. */
export const RETURN_URL_KEY = 'clingrove.returnUrl';

/** Only addresses inside this app: a single leading slash, so no other origin can be reached. */
export function isSafeReturnUrl(url: unknown): url is string {
  return typeof url === 'string' && /^\/(?![/\\])/.test(url);
}

/** The signed-in user, their roles, and login / logout against Keycloak. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly oidc = inject(OidcSecurityService);
  private readonly language = inject(LanguageService);
  private readonly location = inject(Location);

  /** Access token payload; null while signed out. */
  private readonly accessClaims = signal<TokenClaims | null>(null);
  private readonly idClaims = signal<TokenClaims>({});

  readonly isAuthenticated = computed(() => this.accessClaims() !== null);
  readonly user = computed<ClingroveUser | null>(() => {
    const access = this.accessClaims();
    return access ? userFromClaims({ ...this.idClaims(), ...access }) : null;
  });
  readonly roles = computed(() => rolesFromClaims(this.accessClaims()));
  /** Ids of the user's centers (token "center_ids"); empty for users without centers. */
  readonly centerIds = computed(() => centerIdsFromClaims(this.accessClaims()));

  /**
   * Completes a login redirect if there is one and restores the session.
   * Runs as an app initializer, before the first route is guarded.
   */
  async init(): Promise<void> {
    try {
      const result = await firstValueFrom(this.oidc.checkAuth());
      if (result.isAuthenticated) {
        await this.loadClaims();
        this.language.usePreferred(this.user()?.locale);
        this.restoreReturnUrl();
      }
    } catch (error) {
      console.error('Login check failed', error);
    }
    // Keep the claims in step with silent renew, expiry and logout.
    this.oidc.isAuthenticated$.subscribe(({ isAuthenticated }) => {
      if (isAuthenticated) {
        void this.loadClaims();
      } else {
        this.accessClaims.set(null);
        this.idClaims.set({});
      }
    });
  }

  hasRole(role: string): boolean {
    return this.roles().includes(role);
  }

  /**
   * Redirects to Keycloak (Authorization Code + PKCE). `returnUrl` is the in-app address to open
   * after the login, e.g. the deep link that sent the user here.
   */
  login(returnUrl?: string): void {
    if (isSafeReturnUrl(returnUrl) && returnUrl !== '/') {
      sessionStorage.setItem(RETURN_URL_KEY, returnUrl);
    } else {
      sessionStorage.removeItem(RETURN_URL_KEY);
    }
    this.oidc.authorize();
  }

  /** Ends the Keycloak session and returns to the app's origin. */
  logout(): void {
    this.oidc.logoff().subscribe();
  }

  accessToken(): Observable<string> {
    return this.oidc.getAccessToken();
  }

  /**
   * Puts the address saved by login() back in the address bar. init() runs before the router's
   * first navigation, which then opens it instead of the app's default page.
   */
  private restoreReturnUrl(): void {
    const returnUrl = sessionStorage.getItem(RETURN_URL_KEY);
    sessionStorage.removeItem(RETURN_URL_KEY);
    if (isSafeReturnUrl(returnUrl)) {
      this.location.replaceState(returnUrl);
    }
  }

  private async loadClaims(): Promise<void> {
    const [access, id] = await Promise.all([
      firstValueFrom(this.oidc.getPayloadFromAccessToken()),
      firstValueFrom(this.oidc.getPayloadFromIdToken()),
    ]);
    this.idClaims.set((id as TokenClaims | null) ?? {});
    this.accessClaims.set((access as TokenClaims | null) ?? {});
  }
}
