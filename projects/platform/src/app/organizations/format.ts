/** Date of an ISO timestamp in the UI language, Cairo time. */
export function formatDate(iso: string | null | undefined, lang: string): string {
  if (!iso) {
    return '';
  }
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
    timeZone: 'Africa/Cairo',
  }).format(new Date(iso));
}
