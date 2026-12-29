# @clingrove/scheduler

Scheduling pages, exported as `SCHEDULER_ROUTES` (`schedule`, `configuration`) for an app to lazy load.

- May import `@clingrove/ui` and `@clingrove/i18n` only, never code from an app (checked by ESLint).
  The app that loads the routes adds the role guards.
- Pages inject `SchedulerApi`. The app provides `HttpSchedulerApi`; the clinic app's development
  configuration provides the fake below instead.
- The center picker reads `SCHEDULER_CENTERS`, also provided by the app: centers belong to the
  organization, not to scheduling-service.
- `SCHEDULER_USER_ID` is the signed-in user's ID, also provided by the app. The schedule page keeps
  center, view, grouping and the selected specialty and doctor IDs in `localStorage` under it.
  Never store names or appointments.
- `SCHEDULER_USER_ROLES` gives the signed-in user's roles, also provided by the app. Only
  `ScheduleAccess` reads them, for the toolbar and the three views: a doctor without another role has
  one column, no Group by and no list boxes, and a center picker only with more than one center.
  Choices saved with another role are kept but do not count. Patient names are the server's
  decision: never receive them and hide them.
- Dates (`YYYY-MM-DD`) and times (`HH:mm`, end up to `24:00`) are Cairo wall-clock text. Use the
  helpers in `schedule-time.ts`, not a browser-local `Date`. Weeks start on Saturday.
- Texts are under `scheduler.*` in the app's `assets/i18n/{ar,en}.json`.

The schedule page's day and week views share `schedule-grid.ts` (CSS grid, no calendar library:
column headers, sticky scroll), `schedule-columns.ts` and `specialty-colors.ts`. `day-view.ts` is over
`day-grid.ts`, which places everything by minutes without any UI; `week-view.ts` is over
`week-grid.ts`, a row per day. The week also reads the center's configuration, to hide a weekday it
never opens; when that fails it shows all seven days. `month-view.ts` is over `month-grid.ts`: booked
counts per specialty or doctor, never names. Specialty colors are the `specialty-1` … `-8`
tokens of the `@clingrove/ui` theme.

"Find appointment" (`find-appointment-dialog.ts`, receptionists only) searches upcoming appointments by
mobile or name in the user's own centers; the server decides that scope. Search values go in the POST
body only and, like the results, live in the dialog: never in a URL, a log or storage. Choosing a
result calls `ScheduleStore.openAppointment`, and `day-view.ts` scrolls to it and focuses it.

Absences (`absence-menu.ts`, a doctor's menu in the day view) are one doctor, one center, one date,
today or later, for an org admin and a receptionist. They are never refused because of appointments:
the server marks those `needsRebooking`. `RebookingStore` reads the center's count for the toolbar;
the server adds the list only for whoever may see names. A doctor with `active: false` keeps a
column, without free slots, while the server gives an `upcomingCount`.

The configuration page's cards share `week-editor.ts` (day rows and periods), `slot-picker.ts` and
`save-bar.ts` (409, 412, unsaved changes). Doctor hours are checked against the saved center hours
and the doctor's hours in the other centers of `SCHEDULER_CENTERS`.

## Fake API (`@clingrove/scheduler/testing`)

scheduling-service does not exist yet, so `npm run start:clinic` uses `FakeSchedulerApi`: in memory,
relative to today, reset by a page reload. Production builds must not contain it;
`npm run check:bundle` (also in CI) checks that after `npm run build`.

- Roles come from the signed-in user. A doctor is taken for `sara`. An Org Admin gets counts and
  `busyPeriods`, never `appointments`. The appointment search is for a receptionist, in the centers of
  their token.
- Any center id gets the example data; `fake-center-empty` has no hours set.
- Doctors: `sara` split shifts; `karim` center default slot, a remainder, a slot ending at 24:00;
  `laila` fully booked; `hany` absent with an appointment to rebook; `mona` hours not set;
  `tamer` inactive with an appointment to rebook.
- Closed dates and changes of hours that would strand appointments are refused (409); a stale
  version is refused (412).
- In the browser console, `fakeScheduler.failNext('server')` fails the next call (also `network`,
  `forbidden`, `stale`, `has-appointments`). The fake makes no HTTP request, so the error toast
  interceptor does not run.

```bash
npx ng lint scheduler
npx ng test scheduler --watch=false
npm run build:libs   # optional: apps import the library from source
```
