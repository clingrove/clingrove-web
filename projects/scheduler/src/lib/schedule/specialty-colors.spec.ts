import { specialtyColor, specialtyColorIndex } from './specialty-colors';

const specialty = (id: string, nameEn: string) => ({ id, nameEn });

describe('specialty colors', () => {
  it('cardiology, pediatrics and dermatology have their own: cyan, indigo, plum', () => {
    expect(specialtyColorIndex(specialty('a1', 'Cardiology'))).toBe(0);
    expect(specialtyColorIndex(specialty('b2', ' pediatrics '))).toBe(1);
    expect(specialtyColorIndex(specialty('c3', 'DERMATOLOGY'))).toBe(2);
  });

  it('any other specialty gets its color from its ID alone: the same every time', () => {
    const one = specialtyColorIndex(specialty('5f1c9a', 'Neurology'));
    expect(one).toBeGreaterThanOrEqual(0);
    expect(one).toBeLessThan(8);
    expect(specialtyColorIndex(specialty('5f1c9a', 'Neurology'))).toBe(one);
    // Not from its name, which an admin may change.
    expect(specialtyColorIndex(specialty('5f1c9a', 'Neuro'))).toBe(one);
  });

  it('with more specialties than colors, some share one', () => {
    const used = new Set(
      Array.from({ length: 40 }, (_, n) => specialtyColorIndex(specialty(`id-${n}`, `S${n}`))),
    );
    expect(used.size).toBe(8);
  });

  it('gives the classes of the tint with a line of the accent', () => {
    expect(specialtyColor(0).chip).toContain('bg-specialty-1-soft');
    expect(specialtyColor(0).chip).toContain('border-s-specialty-1');
    expect(specialtyColor(2).heading).toContain('border-t-specialty-3');
    expect(specialtyColor(8).mark).toBe(specialtyColor(0).mark);
  });
});
