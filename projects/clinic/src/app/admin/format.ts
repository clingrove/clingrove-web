import { toNationalPhone } from '@clingrove/ui';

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

/** E.164 from the server (+20…) shown and edited in the national form (01…). */
export function nationalPhone(e164: string | null | undefined): string {
  return e164 ? toNationalPhone(e164) : '';
}

/** Name in the UI language. */
export function localName(item: { nameAr: string; nameEn: string }, lang: string): string {
  return lang === 'ar' ? item.nameAr : item.nameEn;
}
