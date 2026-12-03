import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { translocoTesting } from '../../testing';
import { CenterPicker, selectableCenters } from './center-picker';
import { testCenter } from './doctor-testing';

const center = (id: string, active: boolean, specialtyIds: string[]) =>
  testCenter(id, specialtyIds, active);

const CENTERS = [
  center('a', true, ['dent', 'derm']),
  center('b', true, ['derm']),
  center('c', false, ['dent']), // inactive (R-9)
  center('d', true, ['dent']),
];

describe('selectableCenters (R-2, R-9)', () => {
  it('keeps only active centers that offer the specialty', () => {
    expect(selectableCenters(CENTERS, 'dent').map((c) => c.id)).toEqual(['a', 'd']);
    expect(selectableCenters(CENTERS, 'derm').map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('offers nothing without a specialty, or for one no center offers', () => {
    expect(selectableCenters(CENTERS, null)).toEqual([]);
    expect(selectableCenters(CENTERS, 'cardio')).toEqual([]);
  });
});

describe('CenterPicker', () => {
  async function render(specialtyId: string | null, value: string[] = [], assigned = []) {
    TestBed.configureTestingModule({
      imports: [CenterPicker, translocoTesting()],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(CenterPicker);
    fixture.componentRef.setInput('centers', CENTERS);
    fixture.componentRef.setInput('specialtyId', specialtyId);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('assigned', assigned);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function options(el: HTMLElement): HTMLInputElement[] {
    return [...el.querySelectorAll<HTMLInputElement>('[data-testid="center-option"]')];
  }

  it('lists only the selectable centers', async () => {
    const { el } = await render('dent');
    expect(options(el).map((o) => o.value)).toEqual(['a', 'd']);
  });

  it('says to choose a specialty first', async () => {
    const { el } = await render(null);
    expect(options(el).length).toBe(0);
    expect(el.querySelector('[data-testid="no-centers"]')).not.toBeNull();
  });

  it('keeps an assigned center that left, only to remove it', async () => {
    const { el } = await render('dent', ['c'], [
      { id: 'c', nameAr: 'ج', nameEn: 'C', active: false },
    ] as never);
    const kept = options(el).find((o) => o.value === 'c')!;
    expect(kept.checked).toBeTrue();
    expect(kept.disabled).toBeFalse();
  });

  it('emits the new selection', async () => {
    const { fixture, el } = await render('dent', ['a']);
    const emitted: string[][] = [];
    fixture.componentInstance.valueChange.subscribe((ids) => emitted.push(ids));
    const d = options(el).find((o) => o.value === 'd')!;
    d.click();
    expect(emitted).toEqual([['a', 'd']]);
  });
});
