import { toNationalPhone } from './egyptian-phone';

/** Name in the UI language. */
export function localName(item: { nameAr: string; nameEn: string }, lang: string): string {
  return lang === 'ar' ? item.nameAr : item.nameEn;
}

/** E.164 from the server (+20…) shown and edited in the national form (01…). */
export function nationalPhone(e164: string | null | undefined): string {
  return e164 ? toNationalPhone(e164) : '';
}
