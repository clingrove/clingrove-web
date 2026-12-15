import { formatDate } from './format';

describe('formatDate', () => {
  it('is empty without a date', () => {
    expect(formatDate(null, 'en')).toBe('');
  });

  it('writes Arabic dates with Western digits, like the numbers next to them', () => {
    const text = formatDate('2026-12-15T10:00:00Z', 'ar');
    expect(text).toContain('2026');
    expect(text).not.toMatch(/[٠-٩]/);
  });

  it('writes English dates day month year', () => {
    expect(formatDate('2026-12-15T10:00:00Z', 'en')).toBe('15 Dec 2026');
  });
});
