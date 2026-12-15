/**
 * Date of an ISO timestamp in the UI language, Cairo time. Arabic keeps Western digits
 * (`-u-nu-latn`), so dates match the registration numbers, phones and IDs on the same screen.
 */
export function formatDate(iso: string | null | undefined, lang: string): string {
  if (!iso) {
    return '';
  }
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    dateStyle: 'medium',
    timeZone: 'Africa/Cairo',
  }).format(new Date(iso));
}
