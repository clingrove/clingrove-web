import { ClgMenuItem, activeMenuRoute } from './menu';

describe('activeMenuRoute', () => {
  const items: ClgMenuItem[] = [
    { labelKey: 'home', route: '/' },
    { labelKey: 'patients', route: '/patients' },
    { labelKey: 'qr', route: '/patients/check-in-qr' },
    { labelKey: 'admin', route: '/admin/profile' },
    { labelKey: 'soon', route: '/reports', disabled: true },
  ];

  it('picks the most specific item, not every parent', () => {
    expect(activeMenuRoute(items, '/patients/check-in-qr')).toBe('/patients/check-in-qr');
    expect(activeMenuRoute(items, '/patients')).toBe('/patients');
  });

  it('keeps the parent current on its child pages', () => {
    expect(activeMenuRoute(items, '/patients/42')).toBe('/patients');
    expect(activeMenuRoute(items, '/patients/register?from=p1')).toBe('/patients');
    expect(activeMenuRoute(items, '/patients/42/register#top')).toBe('/patients');
  });

  it('matches whole path segments only, and "/" only on the home page', () => {
    expect(activeMenuRoute(items, '/patients-archive')).toBeUndefined();
    expect(activeMenuRoute(items, '/')).toBe('/');
    expect(activeMenuRoute(items, '/admin/centers')).toBeUndefined();
  });

  it('ignores disabled items', () => {
    expect(activeMenuRoute(items, '/reports')).toBeUndefined();
  });
});
