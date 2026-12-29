import { DoctorDay, Schedule, ScheduleAppointment } from '../data/scheduler.models';
import { DayBlock, buildDayGrid } from './day-grid';
import { ColumnGroup } from './schedule.store';

const DATE = '2026-03-01';
const SPECIALTIES = [
  { id: 'cardiology', nameAr: 'أمراض القلب', nameEn: 'Cardiology', active: true },
  { id: 'pediatrics', nameAr: 'طب الأطفال', nameEn: 'Pediatrics', active: true },
];

const working = (from: string, to: string, more: Partial<DoctorDay> = {}): Partial<DoctorDay> => ({
  periods: [{ from, to }],
  ...more,
});

const appointment = (start: string, end: string): ScheduleAppointment => ({
  id: start,
  start,
  end,
  patientNameAr: 'عمر خالد',
  patientNameEn: 'Omar Khaled',
  status: 'BOOKED',
  needsRebooking: false,
});

/** One doctor per day, d0, d1, …, all of the first specialty. */
function gridOf(...days: Partial<DoctorDay>[]) {
  const doctors = days.map((_, i) => ({
    id: `d${i}`,
    nameAr: `طبيب ${i}`,
    nameEn: `Doctor ${i}`,
    specialtyId: 'cardiology',
    active: true,
  }));
  const schedule: Schedule = {
    centerId: 'maadi',
    from: DATE,
    to: DATE,
    specialties: SPECIALTIES,
    doctors,
    days: days.map((day, i) => ({
      doctorId: `d${i}`,
      date: DATE,
      state: 'WORKING',
      periods: [],
      slotMinutes: 30,
      bookedCount: 0,
      freeCount: 0,
      appointments: [],
      ...day,
    })),
  };
  const groups: ColumnGroup[] = [
    { by: 'specialty', id: 'cardiology', specialty: SPECIALTIES[0], doctors },
  ];
  return buildDayGrid(schedule, groups, 'en');
}

const show = (blocks: DayBlock[], kind: DayBlock['kind']) =>
  blocks
    .filter((block) => block.kind === kind)
    .map((block) => [block.start, block.end, ...(block.kind === 'grey' ? [block.reason] : [])]);

describe('buildDayGrid', () => {
  it('runs from the earliest start to the latest end and marks the full hours', () => {
    const { axis } = gridOf(working('09:30', '11:00'), working('10:00', '12:30'));
    expect([axis.start, axis.end]).toEqual([570, 750]);
    expect(axis.ticks.map(({ label }) => label)).toEqual(['09:30', '10:00', '11:00', '12:00']);
  });

  it('leaves out an hour that would touch the first label', () => {
    const { axis } = gridOf(working('09:55', '11:30'));
    expect(axis.ticks.map(({ label }) => label)).toEqual(['09:55', '11:00']);
  });

  it('includes appointments outside the hours, and an end at midnight', () => {
    const { axis } = gridOf(
      working('10:00', '24:00', { appointments: [appointment('08:00', '08:30')] }),
    );
    expect([axis.start, axis.end]).toEqual([480, 1440]);
  });

  it('puts different slot lengths on the same axis', () => {
    const { columns } = gridOf(
      working('10:00', '11:00', { slotMinutes: 10 }),
      working('10:00', '11:00', { slotMinutes: 45 }),
    );
    expect(show(columns[0].blocks, 'free').length).toBe(6);
    expect(show(columns[0].blocks, 'free')[5]).toEqual([650, 660]);
    // The last 15 minutes are too short for a slot.
    expect(show(columns[1].blocks, 'free')).toEqual([[600, 645]]);
  });

  it('a split shift has a break, and outside hours before and after', () => {
    const { columns } = gridOf(
      {
        // Not in time order.
        periods: [
          { from: '18:00', to: '20:00' },
          { from: '10:00', to: '12:00' },
        ],
      },
      working('09:00', '21:00'),
    );
    expect(show(columns[0].blocks, 'grey')).toEqual([
      [540, 600, 'OUTSIDE_HOURS'],
      [720, 1080, 'BREAK'],
      [1200, 1260, 'OUTSIDE_HOURS'],
    ]);
    expect(show(columns[1].blocks, 'grey')).toEqual([]);
  });

  for (const state of ['OFF', 'CENTER_CLOSED', 'ABSENT', 'HOURS_NOT_SET'] as const) {
    it(`${state} is grey for the whole axis`, () => {
      const { columns } = gridOf({ state }, working('09:00', '10:00'));
      expect(show(columns[0].blocks, 'grey')).toEqual([[540, 600, state]]);
      expect(show(columns[0].blocks, 'free')).toEqual([]);
    });
  }

  it('without any times there is no time label, only the reason', () => {
    const { axis, columns } = gridOf({ state: 'CENTER_CLOSED' });
    expect(axis.ticks).toEqual([]);
    expect(axis.end).toBeGreaterThan(axis.start);
    expect(show(columns[0].blocks, 'grey').length).toBe(1);
  });

  it('an off-grid appointment keeps its time and hides the free slots it overlaps', () => {
    const { columns } = gridOf(
      working('10:00', '12:00', { appointments: [appointment('10:20', '10:40')] }),
    );
    expect(show(columns[0].blocks, 'appointment')).toEqual([[620, 640]]);
    expect(show(columns[0].blocks, 'free')).toEqual([
      [660, 690],
      [690, 720],
    ]);
  });

  it('writes the reason beside an appointment in a grey area, not under it', () => {
    const { columns } = gridOf(
      { state: 'ABSENT', appointments: [appointment('09:00', '09:30')] },
      working('09:00', '12:00'),
    );
    const grey = columns[0].blocks[0];
    expect(grey.kind === 'grey' && grey.labelStart).toBe(570);
    expect(show(columns[0].blocks, 'appointment')).toEqual([[540, 570]]);
  });

  it('busy periods take the place of appointments the user may not see', () => {
    const { columns } = gridOf(
      working('10:00', '11:00', {
        appointments: undefined,
        busyPeriods: [{ from: '10:00', to: '10:30' }],
      }),
    );
    expect(show(columns[0].blocks, 'busy')).toEqual([[600, 630]]);
    expect(show(columns[0].blocks, 'free')).toEqual([[630, 660]]);
  });
});
