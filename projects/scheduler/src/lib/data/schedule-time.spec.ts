import {
  addDays,
  addMonths,
  cairoTime,
  cairoToday,
  datesBetween,
  isValidPeriod,
  monthRange,
  overlapOf,
  slotsOfDay,
  slotsOfPeriod,
  toMinutes,
  toTime,
  weekRange,
  weekdayIndex,
} from './schedule-time';

const period = (from: string, to: string) => ({ from, to });

describe('schedule-time', () => {
  it('reads and writes times up to 24:00', () => {
    for (const [time, minutes] of [
      ['00:00', 0],
      ['09:05', 545],
      ['24:00', 1440],
    ] as const) {
      expect(toMinutes(time)).toBe(minutes);
      expect(toTime(minutes)).toBe(time);
    }
    for (const bad of ['9:00', '24:01', '12:60', '']) {
      expect(() => toMinutes(bad)).toThrowError(RangeError);
    }
  });

  it('a period ends after it starts, on the same day', () => {
    expect(isValidPeriod(period('22:00', '24:00'))).toBeTrue();
    expect(isValidPeriod(period('22:00', '02:00'))).toBeFalse();
    expect(isValidPeriod(period('10:00', '10:00'))).toBeFalse();
    expect(isValidPeriod(period('10:00', '25:00'))).toBeFalse();
  });

  describe('slots', () => {
    it('fill a period', () => {
      expect(slotsOfPeriod(period('10:00', '11:00'), 30)).toEqual([
        period('10:00', '10:30'),
        period('10:30', '11:00'),
      ]);
    });

    it('leave out a remainder shorter than a slot', () => {
      expect(slotsOfPeriod(period('09:00', '09:50'), 20)).toEqual([
        period('09:00', '09:20'),
        period('09:20', '09:40'),
      ]);
      expect(slotsOfPeriod(period('09:00', '09:15'), 20)).toEqual([]);
    });

    it('reach midnight', () => {
      expect(slotsOfPeriod(period('23:00', '24:00'), 30).at(-1)).toEqual(period('23:30', '24:00'));
    });

    it('of split shifts are in order and never span the break', () => {
      const slots = slotsOfDay([period('18:00', '21:00'), period('10:00', '14:00')], 30);
      expect(slots.length).toBe(14);
      expect(slots[7]).toEqual(period('13:30', '14:00'));
      expect(slots[8]).toEqual(period('18:00', '18:30'));
    });

    it('each shift drops its own remainder', () => {
      expect(slotsOfDay([period('09:00', '09:40'), period('10:00', '10:40')], 30)).toEqual([
        period('09:00', '09:30'),
        period('10:00', '10:30'),
      ]);
    });

    it('need a real slot length', () => {
      expect(() => slotsOfPeriod(period('09:00', '10:00'), 0)).toThrowError(RangeError);
    });
  });

  it('the overlap of two periods is the time they share', () => {
    const morning = period('10:00', '14:00');
    expect(overlapOf(morning, period('13:00', '15:00'))).toEqual(period('13:00', '14:00'));
    expect(overlapOf(period('13:00', '15:00'), morning)).toEqual(period('13:00', '14:00'));
    expect(overlapOf(morning, period('11:00', '12:00'))).toEqual(period('11:00', '12:00'));
    expect(overlapOf(morning, period('14:00', '15:00'))).toBeNull();
    expect(overlapOf(morning, period('18:00', '21:00'))).toBeNull();
  });

  describe('dates', () => {
    it('weeks run from Saturday to Friday', () => {
      const week = { from: '2026-12-26', to: '2027-01-01' };
      for (const date of ['2026-12-26', '2026-12-29', '2027-01-01']) {
        expect(weekRange(date)).toEqual(week);
      }
      expect(weekRange('2027-01-02').from).toBe('2027-01-02');
      expect(weekdayIndex('2026-12-26')).toBe(0);
      expect(weekdayIndex('2027-01-01')).toBe(6);
    });

    it('step over month ends and clock changes', () => {
      expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
      // Egypt moves its clocks on the last Friday of April and the last Thursday of October.
      expect(datesBetween('2026-04-23', '2026-04-25')).toEqual([
        '2026-04-23',
        '2026-04-24',
        '2026-04-25',
      ]);
      expect(datesBetween('2026-04-25', '2026-04-23')).toEqual([]);
    });

    it('months run from the first to the last day, and a step stays inside the month', () => {
      expect(monthRange('2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
      expect(monthRange('2026-12-31')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
      expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
      expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
      expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    });

    it('refuse a text that is not a real date', () => {
      expect(() => addDays('2026-02-30', 1)).toThrowError(RangeError);
      expect(() => addDays('29/12/2026', 1)).toThrowError(RangeError);
    });

    it('the time is the one in Cairo, also just after midnight', () => {
      expect(cairoTime(new Date('2026-03-01T08:05:00Z'))).toBe('10:05');
      expect(cairoTime(new Date('2026-12-28T22:07:00Z'))).toBe('00:07');
    });

    it('today is the day in Cairo', () => {
      expect(cairoToday(new Date('2026-12-28T21:59:00Z'))).toBe('2026-12-28');
      expect(cairoToday(new Date('2026-12-28T22:00:00Z'))).toBe('2026-12-29');
    });
  });
});
