/** Whole class names, so Tailwind finds them. The tokens are in the theme of @clingrove/ui. */
const SPECIALTY_COLORS = [
  { heading: 'bg-specialty-1-soft text-specialty-1', border: 'border-specialty-1' },
  { heading: 'bg-specialty-2-soft text-specialty-2', border: 'border-specialty-2' },
  { heading: 'bg-specialty-3-soft text-specialty-3', border: 'border-specialty-3' },
  { heading: 'bg-specialty-4-soft text-specialty-4', border: 'border-specialty-4' },
  { heading: 'bg-specialty-5-soft text-specialty-5', border: 'border-specialty-5' },
  { heading: 'bg-specialty-6-soft text-specialty-6', border: 'border-specialty-6' },
  { heading: 'bg-specialty-7-soft text-specialty-7', border: 'border-specialty-7' },
  { heading: 'bg-specialty-8-soft text-specialty-8', border: 'border-specialty-8' },
] as const;

/** The colors of a specialty by its position in the center's list. */
export function specialtyColor(index: number): (typeof SPECIALTY_COLORS)[number] {
  return SPECIALTY_COLORS[index % SPECIALTY_COLORS.length];
}
