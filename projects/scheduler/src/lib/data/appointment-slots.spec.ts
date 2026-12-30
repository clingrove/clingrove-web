import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import {
  SCHEDULER_CLOCK,
  SlotDay,
  busyPeriodsOf,
  endOfSlots,
  freeSlotsFrom,
  lengthLimit,
  nextFreeStart,
} from './appointment-slots';
import { Period } from './scheduler.models';

const period = (from: string, to: string): Period => ({ from, to });
/** Split shifts with a break from 14:00 to 18:00. */
const DAY: SlotDay = {
  date: '2026-12-29',
  periods: [period('10:00', '14:00'), period('18:00', '21:00')],
  slotMinutes: 30,
};
/** Cairo is UTC+2 in December: 08:05 UTC is 10:05 there. */
const at = (utcTime: string, date = '2026-12-29') => new Date(`${date}T${utcTime}:00Z`);

describe('appointment slots', () => {
  describe('endOfSlots', () => {
    it('is the start plus slots of the slot length', () => {
      expect(endOfSlots('10:00', 1, 30)).toBe('10:30');
      expect(endOfSlots('09:40', 2, 20)).toBe('10:20');
      expect(endOfSlots('22:00', 4, 30)).toBe('24:00');
    });

    it('takes 1 to 4 whole slots, on the same day', () => {
      for (const slots of [0, 5, 1.5]) {
        expect(() => endOfSlots('10:00', slots, 30)).toThrowError(RangeError);
      }
      expect(() => endOfSlots('10:00', 1, 0)).toThrowError(RangeError);
      expect(() => endOfSlots('23:30', 2, 30)).toThrowError(RangeError);
    });
  });

  describe('freeSlotsFrom', () => {
    it('counts free slots in a row, up to four', () => {
      expect(freeSlotsFrom('10:00', DAY, [])).toBe(4);
      expect(freeSlotsFrom('10:00', DAY, [], 2)).toBe(2);
    });

    it('stops at the first booked slot', () => {
      const busy = [period('11:00', '12:00')];
      expect(freeSlotsFrom('10:00', DAY, busy)).toBe(2);
      expect(freeSlotsFrom('10:30', DAY, busy)).toBe(1);
      expect(freeSlotsFrom('11:00', DAY, busy)).toBe(0);
      expect(freeSlotsFrom('11:30', DAY, busy)).toBe(0);
      expect(freeSlotsFrom('12:00', DAY, busy)).toBe(4);
    });

    it('stays inside one period: never across the break or past the end', () => {
      expect(freeSlotsFrom('13:00', DAY, [])).toBe(2);
      expect(freeSlotsFrom('13:30', DAY, [])).toBe(1);
      expect(freeSlotsFrom('20:30', DAY, [])).toBe(1);
      // Two periods that touch are still two periods.
      const touching = { ...DAY, periods: [period('10:00', '11:00'), period('11:00', '12:00')] };
      expect(freeSlotsFrom('10:30', touching, [])).toBe(1);
    });

    it('is 0 when the start is not the start of a slot', () => {
      expect(freeSlotsFrom('10:15', DAY, [])).toBe(0);
      expect(freeSlotsFrom('14:00', DAY, [])).toBe(0);
      expect(freeSlotsFrom('09:30', DAY, [])).toBe(0);
      expect(freeSlotsFrom('10:00', { ...DAY, periods: [] }, [])).toBe(0);
      // 20 minutes are left over: not a slot.
      expect(
        freeSlotsFrom('13:00', { periods: [period('09:00', '13:20')], slotMinutes: 30 }, []),
      ).toBe(0);
    });
  });

  describe('nextFreeStart', () => {
    it('is the first free slot that has not ended', () => {
      expect(nextFreeStart(DAY, [], at('06:00'))).toBe('10:00');
      expect(nextFreeStart(DAY, [], at('08:05'))).toBe('10:00');
      expect(nextFreeStart(DAY, [], at('08:30'))).toBe('10:30');
      expect(nextFreeStart(DAY, [period('10:00', '11:30')], at('08:05'))).toBe('11:30');
    });

    it('goes over the break to the next period', () => {
      expect(nextFreeStart(DAY, [], at('12:00'))).toBe('18:00');
      expect(nextFreeStart(DAY, [period('13:30', '14:00')], at('11:40'))).toBe('18:00');
    });

    it('finds room for several slots in one period', () => {
      const busy = [period('10:30', '11:00'), period('13:00', '13:30')];
      expect(nextFreeStart(DAY, busy, at('06:00'), 2)).toBe('11:00');
      expect(nextFreeStart(DAY, busy, at('06:00'), 4)).toBe('11:00');
      expect(nextFreeStart(DAY, [period('10:30', '13:30')], at('06:00'), 2)).toBe('18:00');
    });

    it('is null when the day is full or over, and on any day but today', () => {
      expect(nextFreeStart(DAY, [period('10:00', '21:00')], at('06:00'))).toBeNull();
      expect(nextFreeStart(DAY, [], at('19:00'))).toBeNull();
      expect(nextFreeStart({ ...DAY, periods: [] }, [], at('06:00'))).toBeNull();
      expect(nextFreeStart(DAY, [], at('06:00', '2026-12-28'))).toBeNull();
    });

    it('uses the date and time of Cairo, not of the browser or UTC', () => {
      // 22:30 UTC on the 28th is 00:30 on the 29th in Cairo.
      expect(nextFreeStart(DAY, [], at('22:30', '2026-12-28'))).toBe('10:00');
      // 22:30 UTC on the 29th is already the 30th there.
      expect(nextFreeStart(DAY, [], at('22:30'))).toBeNull();
    });
  });

  describe('lengthLimit', () => {
    const split = (slotMinutes: number) => ({
      periods: [period('10:00', '13:00'), period('18:00', '21:00')],
      slotMinutes,
    });

    it('the next slot is booked', () => {
      expect(lengthLimit('10:00', split(30), [period('11:00', '11:30')])).toBe('BOOKED');
      // An appointment made with another slot length covers a part of the next slot.
      expect(lengthLimit('10:00', split(20), [period('10:30', '11:00')])).toBe('BOOKED');
    });

    it('the period ends before a break', () => {
      expect(lengthLimit('12:00', split(30), [])).toBe('BREAK');
      expect(lengthLimit('12:40', split(20), [])).toBe('BREAK');
      // 45 minutes: 10:00, 10:45, 11:30 and 12:15; nothing fits after 12:15.
      expect(lengthLimit('11:30', split(45), [])).toBe('BREAK');
    });

    it('the working hours end', () => {
      expect(lengthLimit('20:00', split(30), [])).toBe('END_OF_HOURS');
      expect(lengthLimit('20:15', split(45), [])).toBe('END_OF_HOURS');
      // A booked time comes first when it is before the end.
      expect(lengthLimit('19:00', split(30), [period('20:00', '20:30')])).toBe('BOOKED');
      // Periods in any order.
      const reversed = { periods: [...split(30).periods].reverse(), slotMinutes: 30 };
      expect(lengthLimit('12:30', reversed, [])).toBe('BREAK');
      expect(lengthLimit('20:30', reversed, [])).toBe('END_OF_HOURS');
    });

    it('a time outside the hours has none to be in', () => {
      expect(lengthLimit('15:00', split(30), [])).toBe('END_OF_HOURS');
    });
  });

  it('busyPeriodsOf reads appointments or busy periods', () => {
    expect(busyPeriodsOf({ appointments: [{ start: '10:00', end: '11:00' }] })).toEqual([
      period('10:00', '11:00'),
    ]);
    expect(busyPeriodsOf({ busyPeriods: [period('12:00', '12:30')] })).toEqual([
      period('12:00', '12:30'),
    ]);
    expect(busyPeriodsOf({})).toEqual([]);
  });

  it('the clock can be replaced', () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    expect(TestBed.inject(SCHEDULER_CLOCK)()).toEqual(jasmine.any(Date));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SCHEDULER_CLOCK, useValue: () => at('08:05') },
      ],
    });
    expect(nextFreeStart(DAY, [], TestBed.inject(SCHEDULER_CLOCK)())).toBe('10:00');
  });
});
