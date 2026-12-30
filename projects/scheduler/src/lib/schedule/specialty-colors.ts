/**
 * Whole class names, so Tailwind finds them. The tokens are in the theme of @clingrove/ui, in this
 * order: cyan, indigo, plum, slate, brown, steel, violet, rose.
 *
 * heading: over the doctors of a specialty. chip: an appointment, or a count of them. Both are the
 * tint under dark text with a 3px line of the accent. The line of a chip is straight: its corners
 * are round only on the far side. mark: a small square beside a name. pill: a status on a chip, white on the accent.
 */
const SPECIALTY_COLORS = [
  {
    heading: 'border-t-[3px] border-t-specialty-1 bg-specialty-1-soft text-ink-900',
    chip: 'rounded-e-md border-s-[3px] border-s-specialty-1 bg-specialty-1-soft text-ink-900',
    mark: 'bg-specialty-1',
    pill: 'bg-specialty-1 text-white',
  },
  {
    heading: 'border-t-[3px] border-t-specialty-2 bg-specialty-2-soft text-ink-900',
    chip: 'rounded-e-md border-s-[3px] border-s-specialty-2 bg-specialty-2-soft text-ink-900',
    mark: 'bg-specialty-2',
    pill: 'bg-specialty-2 text-white',
  },
  {
    heading: 'border-t-[3px] border-t-specialty-3 bg-specialty-3-soft text-ink-900',
    chip: 'rounded-e-md border-s-[3px] border-s-specialty-3 bg-specialty-3-soft text-ink-900',
    mark: 'bg-specialty-3',
    pill: 'bg-specialty-3 text-white',
  },
  {
    heading: 'border-t-[3px] border-t-specialty-4 bg-specialty-4-soft text-ink-900',
    chip: 'rounded-e-md border-s-[3px] border-s-specialty-4 bg-specialty-4-soft text-ink-900',
    mark: 'bg-specialty-4',
    pill: 'bg-specialty-4 text-white',
  },
  {
    heading: 'border-t-[3px] border-t-specialty-5 bg-specialty-5-soft text-ink-900',
    chip: 'rounded-e-md border-s-[3px] border-s-specialty-5 bg-specialty-5-soft text-ink-900',
    mark: 'bg-specialty-5',
    pill: 'bg-specialty-5 text-white',
  },
  {
    heading: 'border-t-[3px] border-t-specialty-6 bg-specialty-6-soft text-ink-900',
    chip: 'rounded-e-md border-s-[3px] border-s-specialty-6 bg-specialty-6-soft text-ink-900',
    mark: 'bg-specialty-6',
    pill: 'bg-specialty-6 text-white',
  },
  {
    heading: 'border-t-[3px] border-t-specialty-7 bg-specialty-7-soft text-ink-900',
    chip: 'rounded-e-md border-s-[3px] border-s-specialty-7 bg-specialty-7-soft text-ink-900',
    mark: 'bg-specialty-7',
    pill: 'bg-specialty-7 text-white',
  },
  {
    heading: 'border-t-[3px] border-t-specialty-8 bg-specialty-8-soft text-ink-900',
    chip: 'rounded-e-md border-s-[3px] border-s-specialty-8 bg-specialty-8-soft text-ink-900',
    mark: 'bg-specialty-8',
    pill: 'bg-specialty-8 text-white',
  },
] as const;

/** A specialty with a color of its own, by its English name; every other one gets it from its ID. */
const FIXED: Record<string, number> = { cardiology: 0, pediatrics: 1, dermatology: 2 };

/**
 * Which color a specialty has. It depends on the specialty alone, never on its place in a list, so
 * hiding other specialties or doctors does not change it. With more specialties than colors, some
 * share one.
 */
export function specialtyColorIndex(specialty: { id: string; nameEn: string }): number {
  const fixed = FIXED[specialty.nameEn.trim().toLowerCase()];
  if (fixed !== undefined) {
    return fixed;
  }
  let hash = 0;
  for (const letter of specialty.id) {
    hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  }
  return hash % SPECIALTY_COLORS.length;
}

/** The colors by the number that specialtyColorIndex gives. */
export function specialtyColor(index: number): (typeof SPECIALTY_COLORS)[number] {
  return SPECIALTY_COLORS[index % SPECIALTY_COLORS.length];
}
