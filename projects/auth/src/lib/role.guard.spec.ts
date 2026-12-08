import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';

import { AuthService } from './auth.service';
import { roleGuard } from './role.guard';

describe('roleGuard', () => {
  let auth: { isAuthenticated: jasmine.Spy; hasRole: jasmine.Spy; login: jasmine.Spy };

  function run(roles: string[], url = '/'): ReturnType<ReturnType<typeof roleGuard>> {
    return TestBed.runInInjectionContext(() =>
      roleGuard(roles)({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );
  }

  beforeEach(() => {
    auth = {
      isAuthenticated: jasmine.createSpy('isAuthenticated').and.returnValue(true),
      hasRole: jasmine.createSpy('hasRole').and.callFake((role: string) => role === 'SUPER_USER'),
      login: jasmine.createSpy('login'),
    };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: AuthService, useValue: auth },
      ],
    });
  });

  it('allows any signed-in user when no role is required', () => {
    auth.hasRole.and.returnValue(false);
    expect(run([])).toBeTrue();
  });

  it('allows a user with one of the roles', () => {
    expect(run(['ORG_ADMIN', 'SUPER_USER'])).toBeTrue();
  });

  it('denies a user without the role and sends them to /no-access', () => {
    const result = run(['ORG_ADMIN']);
    expect(result instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/no-access');
  });

  it('starts the login when signed out', () => {
    auth.isAuthenticated.and.returnValue(false);
    expect(run(['SUPER_USER'])).toBeFalse();
    expect(auth.login).toHaveBeenCalled();
  });

  it('passes the requested page to the login so the user comes back to it', () => {
    auth.isAuthenticated.and.returnValue(false);
    run(['SUPER_USER'], '/organizations/42?tab=centers');
    expect(auth.login).toHaveBeenCalledWith('/organizations/42?tab=centers');
  });
});
