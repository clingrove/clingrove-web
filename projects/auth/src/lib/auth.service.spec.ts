import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '@clingrove/i18n';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';

import { AuthService } from './auth.service';

describe('AuthService', () => {
  let language: jasmine.SpyObj<LanguageService>;

  async function signIn(access: Record<string, unknown>, id: Record<string, unknown> = {}) {
    const oidc = {
      checkAuth: () => of({ isAuthenticated: true }),
      isAuthenticated$: of({ isAuthenticated: true, allConfigsAuthenticated: [] }),
      getPayloadFromAccessToken: () => of(access),
      getPayloadFromIdToken: () => of(id),
    };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: OidcSecurityService, useValue: oidc },
        { provide: LanguageService, useValue: language },
      ],
    });
    const service = TestBed.inject(AuthService);
    await service.init();
    return service;
  }

  beforeEach(() => {
    language = jasmine.createSpyObj<LanguageService>('LanguageService', ['usePreferred']);
  });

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
});
