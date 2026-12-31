import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import { SchedulerApi } from './data/scheduler-api';
import { SCHEDULER_CENTERS } from './data/scheduler-centers';
import { SCHEDULER_USER_ID, SCHEDULER_USER_ROLES } from './data/scheduler-user';
import { SCHEDULER_ROUTES } from './scheduler.routes';

// The real texts belong to the app; its own spec checks them.
const texts = (lang: string) => ({
  scheduler: {
    schedule: { title: `schedule ${lang}` },
    appointments: { title: `appointments ${lang}` },
    configuration: { title: `configuration ${lang}` },
  },
});

describe('SCHEDULER_ROUTES', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { ar: texts('ar'), en: texts('en') },
          translocoConfig: {
            availableLangs: ['ar', 'en'],
            defaultLang: 'ar',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter(SCHEDULER_ROUTES),
        { provide: SCHEDULER_CENTERS, useValue: of([]) },
        { provide: SCHEDULER_USER_ID, useValue: () => null },
        { provide: SCHEDULER_USER_ROLES, useValue: () => ['RECEPTIONIST'] },
        // The configuration page reads the appointment types as soon as it opens.
        { provide: SchedulerApi, useValue: { appointmentTypes: () => of([]) } },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  const title = () =>
    harness.routeNativeElement
      ?.querySelector('[data-testid="page-header-title"]')
      ?.textContent?.trim();

  for (const path of ['schedule', 'appointments', 'configuration']) {
    it(`${path} shows its title in the active language`, async () => {
      await harness.navigateByUrl(`/${path}`);
      await harness.fixture.whenStable();
      expect(title()).toBe(`${path} ar`);
      TestBed.inject(LanguageService).use('en', false);
      await harness.fixture.whenStable();
      expect(title()).toBe(`${path} en`);
    });
  }
});
