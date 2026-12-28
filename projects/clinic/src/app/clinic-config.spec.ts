import { parseClinicConfig } from './clinic-config';

describe('parseClinicConfig', () => {
  const auth = {
    authority: 'http://127.0.0.1:8180/realms/clingrove',
    clientId: 'clingrove-web',
    redirectUrl: 'http://app.localhost:8080',
    postLogoutRedirectUri: 'http://app.localhost:8080',
  };

  const enabled = (schedulerEnabled: unknown, devMode: boolean) =>
    parseClinicConfig({ ...auth, schedulerEnabled }, devMode).schedulerEnabled;

  it('without schedulerEnabled: on in development, off in a production build', () => {
    expect(parseClinicConfig(auth, true)).toEqual({ ...auth, schedulerEnabled: true });
    expect(parseClinicConfig(auth, false)).toEqual({ ...auth, schedulerEnabled: false });
  });

  it('schedulerEnabled in the file wins over the build', () => {
    expect(enabled(false, true)).toBeFalse();
    expect(enabled(true, false)).toBeTrue();
  });

  it('a value that is not a boolean is off', () => {
    expect(enabled('true', true)).toBeFalse();
  });
});
