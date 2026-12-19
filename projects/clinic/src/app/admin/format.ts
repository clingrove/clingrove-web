export { localName, nationalPhone } from '@clingrove/ui';

/** A YYYY-MM-DD date in the UI language. */
export function formatDay(iso: string | null | undefined, lang: string): string {
  if (!iso) {
    return '';
  }
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}
