import { Location } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';

import { AuthService, RETURN_URL_KEY, isSafeReturnUrl } from './auth.service';

describe('AuthService', () => {
  let language: jasmine.SpyObj<LanguageService>;
  let location: jasmine.SpyObj<Location>;

  async function signIn(
    access: Record<string, unknown>,
    id: Record<string, unknown> = {},
    isAuthenticated = true,
  ) {
    const oidc = {
      checkAuth: () => of({ isAuthenticated }),
      isAuthenticated$: of({ isAuthenticated, allConfigsAuthenticated: [] }),
      authorize: jasmine.createSpy('authorize'),
      getPayloadFromAccessToken: () => of(access),
      getPayloadFromIdToken: () => of(id),
    };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: OidcSecurityService, useValue: oidc },
        { provide: LanguageService, useValue: language },
        { provide: Location, useValue: location },
      ],
    });
    const service = TestBed.inject(AuthService);
    await service.init();
    return service;
  }

  beforeEach(() => {
    language = jasmine.createSpyObj<LanguageService>('LanguageService', ['usePreferred']);
    location = jasmine.createSpyObj<Location>('Location', ['replaceState']);
    sessionStorage.removeItem(RETURN_URL_KEY);
  });

  afterEach(() => sessionStorage.removeItem(RETURN_URL_KEY));

  it('hasRole reads the flat roles claim of the access token', async () => {
    const auth = await signIn({ roles: ['SUPER_USER', 'ORG_ADMIN'] });
    expect(auth.roles()).toEqual(['SUPER_USER', 'ORG_ADMIN']);
    expect(auth.hasRole('SUPER_USER')).toBeTrue();
    expect(auth.hasRole('DOCTOR')).toBeFalse();
  });

  it('ignores roles that are not in the flat roles claim', async () => {
    const auth = await signIn(
      { realm_access: { roles: ['SUPER_USER'] } },
      { roles: ['SUPER_USER'] },
    );
    expect(auth.hasRole('SUPER_USER')).toBeFalse();
  });

  it('builds the full name from the token', async () => {
    const auth = await signIn({ given_name: 'Org', family_name: 'Admin', preferred_username: 'a' });
    expect(auth.user()?.fullName).toBe('Org Admin');
  });

  it('passes the token locale to the language service', async () => {
    await signIn({ name: 'Super Dev', locale: 'en' });
    expect(language.usePreferred).toHaveBeenCalledWith('en');
  });

  describe('return to the deep link after login', () => {
    it('login saves the requested page', async () => {
      const auth = await signIn({}, {}, false);
      auth.login('/organizations/42?tab=centers');
      expect(sessionStorage.getItem(RETURN_URL_KEY)).toBe('/organizations/42?tab=centers');
    });

    it('login saves nothing for the home page or an address outside the app', async () => {
      const auth = await signIn({}, {}, false);
      for (const url of ['/', '//evil.example', 'https://evil.example', undefined]) {
        sessionStorage.setItem(RETURN_URL_KEY, '/stale');
        auth.login(url);
        expect(sessionStorage.getItem(RETURN_URL_KEY)).withContext(String(url)).toBeNull();
      }
    });

    it('init opens the saved page once signed in, and forgets it', async () => {
      sessionStorage.setItem(RETURN_URL_KEY, '/admin/doctors');
      await signIn({ roles: [] });
      expect(location.replaceState).toHaveBeenCalledWith('/admin/doctors');
      expect(sessionStorage.getItem(RETURN_URL_KEY)).toBeNull();
    });

    it('init keeps the saved page while still signed out', async () => {
      sessionStorage.setItem(RETURN_URL_KEY, '/admin/doctors');
      await signIn({}, {}, false);
      expect(location.replaceState).not.toHaveBeenCalled();
      expect(sessionStorage.getItem(RETURN_URL_KEY)).toBe('/admin/doctors');
    });

    it('init ignores a saved address outside the app', async () => {
      sessionStorage.setItem(RETURN_URL_KEY, '//evil.example');
      await signIn({ roles: [] });
      expect(location.replaceState).not.toHaveBeenCalled();
    });

    it('isSafeReturnUrl accepts only in-app paths', () => {
      expect(isSafeReturnUrl('/a/b?c=1#d')).toBeTrue();
      expect(isSafeReturnUrl('//x')).toBeFalse();
      expect(isSafeReturnUrl('/\\x')).toBeFalse();
      expect(isSafeReturnUrl('x')).toBeFalse();
      expect(isSafeReturnUrl(null)).toBeFalse();
    });
  });
});
