import { toNationalPhone } from './egyptian-phone';

/** Name in the UI language. */
export function localName(item: { nameAr: string; nameEn: string }, lang: string): string {
  return lang === 'ar' ? item.nameAr : item.nameEn;
}

/** Any Arabic letter (not digits or punctuation): the name is searched as nameAr. */
const ARABIC_LETTER = /(?=\p{Script=Arabic})\p{L}/u;

/** The search key of a typed name: Arabic letters nameAr, otherwise nameEn; null when empty. */
export function nameSearchKey(typed: string): { nameAr: string } | { nameEn: string } | null {
  const name = typed.trim().replace(/\s+/g, ' ');
  if (!name) {
    return null;
  }
  return ARABIC_LETTER.test(name) ? { nameAr: name } : { nameEn: name };
}

/** E.164 from the server (+20…) shown and edited in the national form (01…). */
export function nationalPhone(e164: string | null | undefined): string {
  return e164 ? toNationalPhone(e164) : '';
}
