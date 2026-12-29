import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';

import { FAKE_DOCTORS, FAKE_SPECIALTIES } from '../../../testing/src/public-api';
import { TODAY } from '../configuration/closed-dates';
import { SchedulerApi } from '../data/scheduler-api';
import { SCHEDULER_CENTERS, SchedulerCenter } from '../data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from '../data/scheduler-user';
import { Schedule } from '../data/scheduler.models';
import { ScheduleAccess } from './schedule-access';
import { preferencesKey } from './schedule-preferences';
import { ScheduleStore } from './schedule.store';

const CENTERS: SchedulerCenter[] = [
  { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi' },
  { id: 'dokki', nameAr: 'الدقي', nameEn: 'Dokki' },
];

const answer = (centerId: string, from: string, to: string): Schedule => ({
  centerId,
  from,
  to,
  specialties: [...FAKE_SPECIALTIES],
  doctors: [...FAKE_DOCTORS],
  days: [],
});

/** Closed on Friday. */
const CENTER_DAYS = Array.from({ length: 7 }, (_, i) =>
  i === 6 ? [] : [{ from: '09:00', to: '17:00' }],
);

describe('ScheduleStore', () => {
  const USERS = ['user-a', 'user-b'];
  let load: jasmine.Spy<SchedulerApi['schedule']>;
  let config: jasmine.Spy<SchedulerApi['centerConfig']>;

  const clear = () => USERS.forEach((user) => localStorage.removeItem(preferencesKey(user)));
  beforeEach(() => {
    clear();
    load = jasmine.createSpy<SchedulerApi['schedule']>('schedule');
    load.and.callFake((...args) => of(answer(...args)));
    config = jasmine.createSpy<SchedulerApi['centerConfig']>('centerConfig');
    config.and.callFake((centerId) =>
      of({ centerId, defaultSlotMinutes: 30, days: CENTER_DAYS, version: 1 }),
    );
  });
  afterEach(clear);

  /** The page opened by a user; every call is a new visit. */
  function open(
    user: string | null = 'user-a',
    centers: Observable<SchedulerCenter[]> = of(CENTERS),
    roles: readonly string[] = ['RECEPTIONIST'],
  ) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        ScheduleAccess,
        ScheduleStore,
        { provide: SchedulerApi, useValue: { schedule: load, centerConfig: config } },
        { provide: SCHEDULER_CENTERS, useValue: centers },
        { provide: SCHEDULER_USER_ID, useValue: () => user },
        { provide: SCHEDULER_USER_ROLES, useValue: () => roles },
        // A Sunday.
        { provide: TODAY, useValue: () => '2026-03-01' },
      ],
    });
    const store = TestBed.inject(ScheduleStore);
    TestBed.tick();
    return store;
  }

  function openCenter(user?: string | null, centerId = 'maadi') {
    const store = open(user);
    store.setCenter(centerId);
    TestBed.tick();
    return store;
  }

  const saved = (user = 'user-a') => localStorage.getItem(preferencesKey(user));
  const save = (value: unknown, user = 'user-a') =>
    localStorage.setItem(preferencesKey(user), JSON.stringify(value));
  const ids = (items: readonly { id: string }[]) => items.map((item) => item.id);

  it('starts with this week, by specialty, all specialties and all doctors', () => {
    const store = openCenter();
    expect(store.view()).toBe('week');
    expect(store.groupBy()).toBe('specialty');
    expect(store.range()).toEqual({ from: '2026-02-28', to: '2026-03-06' });
    expect(load).toHaveBeenCalledOnceWith('maadi', '2026-02-28', '2026-03-06');
    expect(store.selectedSpecialtyIds()).toEqual(['cardiology', 'pediatrics']);
    // Not tamer, who is inactive, nor his specialty, which has nobody else.
    expect(ids(store.visibleDoctors())).toEqual(['sara', 'hany', 'karim', 'laila', 'mona']);
  });

  describe('center', () => {
    it('is asked for when there are several, and nothing is loaded before', () => {
      expect(open().centerId()).toBe('');
      expect(load).not.toHaveBeenCalled();
    });

    it('is chosen when there is only one', () => {
      expect(open('user-a', of([CENTERS[1]])).centerId()).toBe('dokki');
    });

    it('another one sets both lists back to all', () => {
      const store = openCenter();
      store.setSpecialties(['cardiology']);
      store.setDoctors(['sara']);
      store.setCenter('dokki');
      expect(store.specialties()).toBeNull();
      TestBed.tick();
      expect(store.selectedSpecialtyIds()).toEqual(['cardiology', 'pediatrics']);
      expect(store.visibleDoctors().length).toBe(5);
      expect(JSON.parse(saved()!)).toEqual(
        jasmine.objectContaining({ centerId: 'dokki', specialtyIds: null, doctorIds: null }),
      );
    });

    it('a failed list of centers can be read again', () => {
      let fail = true;
      const store = open(
        'user-a',
        new Observable((observer) => (fail ? observer.error(new Error()) : observer.next(CENTERS))),
      );
      expect(store.centersFailed()).toBeTrue();
      fail = false;
      store.loadCenters();
      expect(store.centersFailed()).toBeFalse();
      expect(store.centers()).toEqual(CENTERS);
    });
  });

  describe('lists', () => {
    it('an unticked specialty takes its doctors away, and they come back selected', () => {
      const store = openCenter();
      store.setDoctors(['sara', 'karim']);
      store.setSpecialties(['pediatrics']);
      expect(ids(store.listedDoctors().flatMap(({ doctors }) => doctors))).toEqual([
        'karim',
        'laila',
        'mona',
      ]);
      expect(store.selectedDoctorIds()).toEqual(['karim']);
      store.setSpecialties(['cardiology', 'pediatrics']);
      // Both doctors of cardiology; the choice in pediatrics is kept.
      expect(store.selectedDoctorIds()).toEqual(['sara', 'hany', 'karim']);
    });

    it('nothing selected shows nobody, also after a reload', () => {
      const store = openCenter();
      store.setDoctors([]);
      expect(store.visibleDoctors()).toEqual([]);
      expect(store.columnGroups()).toEqual([]);
      expect(open().selectedDoctorIds()).toEqual([]);
      store.setSpecialties([]);
      expect(store.selectedDoctorIds()).toEqual([]);
      store.setSpecialties(['cardiology']);
      expect(store.selectedDoctorIds()).toEqual(['sara', 'hany']);
    });

    it('stay as they are in another week', () => {
      const store = openCenter();
      store.setDoctors(['sara']);
      store.move(1);
      TestBed.tick();
      expect(store.selectedDoctorIds()).toEqual(['sara']);
    });
  });

  it('groups the columns by specialty, doctor or day', () => {
    const store = openCenter();
    store.setDoctors(['sara', 'hany', 'laila']);
    const groups = () =>
      store
        .columnGroups()
        .map((group) => [group.id, group.by === 'doctor' ? group.dates : ids(group.doctors)]);
    expect(groups()).toEqual([
      ['cardiology', ['sara', 'hany']],
      ['pediatrics', ['laila']],
    ]);
    store.setView('day');
    store.setGroupBy('doctor');
    expect(groups()).toEqual([
      ['sara', ['2026-03-01']],
      ['hany', ['2026-03-01']],
      ['laila', ['2026-03-01']],
    ]);
    store.setView('week');
    store.setGroupBy('day');
    expect(groups().length).toBe(7);
    expect(groups()[0]).toEqual(['2026-02-28', ['sara', 'hany', 'laila']]);
  });

  describe('dates', () => {
    const moves = {
      day: {
        next: { from: '2026-03-02', to: '2026-03-02' },
        previous: { from: '2026-02-28', to: '2026-02-28' },
      },
      week: {
        next: { from: '2026-03-07', to: '2026-03-13' },
        previous: { from: '2026-02-21', to: '2026-02-27' },
      },
      month: {
        next: { from: '2026-04-01', to: '2026-04-30' },
        previous: { from: '2026-02-01', to: '2026-02-28' },
      },
    } as const;

    for (const view of ['day', 'week', 'month'] as const) {
      it(`${view}: next, today and previous load their dates`, () => {
        const store = openCenter();
        store.setView(view);
        const today = store.range();
        const expectLoaded = ({ from, to }: { from: string; to: string }) => {
          TestBed.tick();
          expect(store.range()).toEqual({ from, to });
          expect(load.calls.mostRecent().args).toEqual(['maadi', from, to]);
          expect(store.schedule()?.from).toBe(from);
        };
        store.move(1);
        expectLoaded(moves[view].next);
        store.goToToday();
        expectLoaded(today);
        store.move(-1);
        expectLoaded(moves[view].previous);
      });
    }
  });

  describe('weekly hours of the center', () => {
    it('are read once for the weeks of a center', () => {
      const store = openCenter();
      expect(store.centerDays()).toEqual(CENTER_DAYS);
      store.move(1);
      TestBed.tick();
      expect(store.centerDays()).toEqual(CENTER_DAYS);
      expect(config).toHaveBeenCalledOnceWith('maadi');
      store.setCenter('dokki');
      expect(store.centerDays()).toBeNull();
      TestBed.tick();
      expect(config.calls.mostRecent().args).toEqual(['dokki']);
    });

    it('are not read for a day', () => {
      save({ centerId: 'maadi', view: 'day' });
      open();
      expect(load).toHaveBeenCalled();
      expect(config).not.toHaveBeenCalled();
    });

    it('that cannot be read do not stop the schedule', () => {
      config.and.returnValue(throwError(() => new Error()));
      const store = openCenter();
      expect(store.failed()).toBeFalse();
      expect(store.schedule()).not.toBeNull();
      expect(store.centerDays()).toBeNull();
    });
  });

  describe('loading', () => {
    /** Requests that stay open until the test answers them. */
    function pending() {
      const requests: { subject: Subject<Schedule>; cancelled: boolean }[] = [];
      load.and.callFake(() => {
        const request = { subject: new Subject<Schedule>(), cancelled: false };
        requests.push(request);
        return new Observable((observer) => {
          const subscription = request.subject.subscribe(observer);
          return () => {
            request.cancelled = true;
            subscription.unsubscribe();
          };
        });
      });
      return requests;
    }

    it('a new range cancels the request of the last one', () => {
      const requests = pending();
      const store = openCenter();
      expect(store.loading()).toBeTrue();
      store.move(1);
      TestBed.tick();
      expect(requests.map((request) => request.cancelled)).toEqual([true, false]);
      requests[1].subject.next(answer('maadi', '2026-03-07', '2026-03-13'));
      expect(store.loading()).toBeFalse();
      expect(store.schedule()?.from).toBe('2026-03-07');
    });

    it('a new center cancels the request of the last one', () => {
      const requests = pending();
      const store = openCenter();
      store.setCenter('dokki');
      TestBed.tick();
      expect(requests.map((request) => request.cancelled)).toEqual([true, false]);
      expect(load.calls.mostRecent().args[0]).toBe('dokki');
    });

    it('leaving the page cancels the request', () => {
      const requests = pending();
      openCenter();
      TestBed.resetTestingModule();
      expect(requests[0].cancelled).toBeTrue();
    });

    it('keeps the lists, but not the data, while other dates load', () => {
      const store = openCenter();
      load.and.returnValue(NEVER);
      store.move(1);
      TestBed.tick();
      expect(store.visibleDoctors().length).toBe(5);
      expect(store.schedule()).toBeNull();
    });

    it('the same dates in another grouping are not loaded again', () => {
      const store = openCenter();
      store.setGroupBy('day');
      store.setDoctors(['sara']);
      store.goToToday();
      TestBed.tick();
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('a failure can be tried again', () => {
      load.and.returnValue(throwError(() => new Error()));
      const store = openCenter();
      expect(store.failed()).toBeTrue();
      expect(store.loading()).toBeFalse();
      load.and.callFake((...args) => of(answer(...args)));
      store.retry();
      TestBed.tick();
      expect(store.failed()).toBeFalse();
      expect(store.schedule()).not.toBeNull();
    });
  });

  describe('preferences', () => {
    it('come back on the next visit; the date is today again', () => {
      const store = openCenter();
      store.setView('month');
      store.setGroupBy('doctor');
      store.setSpecialties(['pediatrics']);
      store.setDoctors(['laila']);
      store.move(1);
      const next = open();
      expect(next.centerId()).toBe('maadi');
      expect(next.view()).toBe('month');
      expect(next.groupBy()).toBe('doctor');
      expect(next.selectedSpecialtyIds()).toEqual(['pediatrics']);
      expect(next.selectedDoctorIds()).toEqual(['laila']);
      expect(next.date()).toBe('2026-03-01');
    });

    it('are kept apart for two users', () => {
      openCenter('user-a').setSpecialties(['cardiology']);
      const other = open('user-b');
      expect(other.centerId()).toBe('');
      other.setCenter('dokki');
      other.setView('day');
      const first = open('user-a');
      expect(first.centerId()).toBe('maadi');
      expect(first.view()).toBe('week');
      expect(first.selectedSpecialtyIds()).toEqual(['cardiology']);
      expect(open('user-b').view()).toBe('day');
    });

    it('hold choices and IDs only', () => {
      const store = openCenter();
      store.setDoctors(['sara']);
      expect(JSON.parse(saved()!)).toEqual({
        centerId: 'maadi',
        view: 'week',
        groupBy: 'specialty',
        specialtyIds: null,
        doctorIds: ['sara'],
      });
    });

    it('nothing is stored for an unknown user', () => {
      const before = localStorage.length;
      openCenter(null).setView('day');
      expect(localStorage.length).toBe(before);
    });

    it('IDs that no longer exist are ignored', () => {
      save({
        centerId: 'maadi',
        specialtyIds: ['cardiology', 'gone'],
        doctorIds: ['sara', 'gone'],
      });
      const store = open();
      expect(store.selectedSpecialtyIds()).toEqual(['cardiology']);
      expect(store.selectedDoctorIds()).toEqual(['sara']);
    });

    it('lists with only unknown IDs go back to all', () => {
      save({ centerId: 'maadi', specialtyIds: ['gone'], doctorIds: ['gone'] });
      const store = open();
      expect(store.selectedSpecialtyIds()).toEqual(['cardiology', 'pediatrics']);
      expect(store.visibleDoctors().length).toBe(5);
    });

    it('a center that no longer exists is asked for again, with its lists dropped', () => {
      save({ centerId: 'gone', specialtyIds: ['cardiology'], doctorIds: [] });
      const store = open();
      expect(store.centerId()).toBe('');
      store.setCenter('maadi');
      TestBed.tick();
      expect(store.visibleDoctors().length).toBe(5);
    });

    it('of another role do not count for a doctor, and are kept for that role', () => {
      const choices = { groupBy: 'day', specialtyIds: ['pediatrics'], doctorIds: ['karim'] };
      save({ centerId: 'maadi', view: 'week', ...choices });
      const store = open('user-a', of(CENTERS), ['DOCTOR']);
      expect(store.groupBy()).toBe('doctor');
      expect(store.selectedSpecialtyIds()).toEqual(['cardiology', 'pediatrics']);
      expect(store.visibleDoctors().length).toBe(5);
      store.setView('month');
      expect(JSON.parse(saved()!)).toEqual({ centerId: 'maadi', view: 'month', ...choices });
    });

    it('a stored value that is not valid is replaced by the default', () => {
      save({ centerId: 5, view: 'year', groupBy: null, specialtyIds: 'x', doctorIds: [1] });
      expect(open().view()).toBe('week');
      expect(open().groupBy()).toBe('specialty');
      localStorage.setItem(preferencesKey('user-a'), '{broken');
      expect(open().centerId()).toBe('');
    });
  });
});
