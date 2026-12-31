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

Appointments (draft contract; only the appointment types have a page, on Configuration, for the
whole organization): `SchedulerApi` has the appointment types (`appointment-types`) and booking, reading, editing, check-in, cancelling and moving (`appointments`,
`appointments/list`). There is no delete: an appointment is cancelled.

- A length is a number of slots, 1 to 4 (`MAX_APPOINTMENT_SLOTS`), never minutes; one patient per
  slot. `appointment-slots.ts` has the pure helpers: `freeSlotsFrom` (free slots in a row inside one
  period, never across a break), `endOfSlots` and `nextFreeStart` (for a walk-in today). "Now" comes
  from `SCHEDULER_CLOCK`, so a test can set it.
- A change sends the version that was read as `If-Match`. `appointmentErrorOf` /
  `appointmentErrorKey` turn a refusal into its code and its text under `errors.appointment.*`:
  409 `slot-taken`, `patient-overlap`, `status-changed`; 422 `not-bookable`, `patient-inactive`;
  412 a stale version.
- `PatientLookup` finds a patient by part of a name or a mobile, or adds a provisional one. Patients
  belong to patient-service, so the app provides it: the clinic app over its own `PatientsApi`
  (`patients-api-lookup.ts`). Names and mobiles go in POST bodies only, and the scheduler gets the
  last three digits of a mobile.
- A walk-in (the toolbar's button, for a receptionist) takes the chosen doctor's next free slot
  today (`walk-in.ts`, over `nextFreeStart`) in the booking dialog. The app may provide
  `SCHEDULER_COMPLETE_REGISTRATION` to open its register page for a provisional patient, by ID.
- An Org Admin never gets patient names or other doctors' appointments: the list and the details
  are for a receptionist (own centers) and a doctor (own appointments).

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

`ScheduleStore` reads the visible range again every 30 seconds (`REFRESH_MS`): only in a visible tab
(at once on return), one request at a time, and not after the session ends. Such a request carries
`refresh=true`, so the server can leave it out of the "schedule opened" audit; the rebooking count
follows it with the same mark. It shows no progress and no toast; when it fails the data stays, with
"Last updated HH:mm". A center without hours gets a message instead of the calendar, with a link to
the configuration for an org admin only.

## Run with the fake API

scheduling-service does not exist yet. `ng serve` uses the fake below; the login, and an org admin's
list of centers, still come from the dev stack.

1. Start the dev stack in IDE mode ([Run in IDE mode](../../README.md#run-in-ide-mode)).
2. `npm run start:clinic`
3. Open <http://app.localhost:8080/scheduling/schedule> and sign in. `/scheduling/configuration` is
   for an org admin. `schedulerEnabled` is on in development unless `assets/config.json` says
   otherwise.

Without a stack: `npm run e2e -- --project=desktop scheduler` runs [e2e/scheduler.spec.ts](../../e2e/scheduler.spec.ts)
on the fake, with the login stubbed (`--ui` to watch it). It also has the axe, keyboard, contrast and
200% zoom checks, in Arabic and English.

## Switch to the real API

`HttpSchedulerApi` is what production builds already use, at `/api/v1/scheduling` on the same origin.
When scheduling-service runs behind the gateway:

1. In `angular.json`, remove the `fileReplacements` entry of `scheduler-api.provider.ts` from the
   clinic app's development configuration (delete `scheduler-api.provider.dev.ts` when nobody needs it).
2. Compare the contract with `scheduler-api.ts` and `scheduler.models.ts`, including `refresh=true`.
   The development replacement also swaps `PatientLookup` for its fake; removing it brings back the
   real patient search.
3. Set `"schedulerEnabled": true` in the `assets/config.json` of each environment: left out, it is off
   in production builds.
4. `e2e/scheduler.spec.ts` runs on the fake of the development build: give it a build that keeps the
   replacement, or stub `/api/v1/scheduling` there.

Keep the fake for the unit tests, and `npm run check:bundle` with it.

## Fake API (`@clingrove/scheduler/testing`)

scheduling-service does not exist yet, so `npm run start:clinic` uses `FakeSchedulerApi`: in memory,
relative to today, reset by a page reload. Production builds must not contain it;
`npm run check:bundle` (also in CI) checks that after `npm run build`.

- Roles come from the signed-in user. A doctor is taken for `sara`. An Org Admin gets counts and
  `busyPeriods`, never `appointments`. The appointment search is for a receptionist, in the centers of
  their token.
- Appointment types: New visit (1 slot), Follow-up (1), Procedure (2) and Home visit (inactive); an
  Org Admin adds and saves them.
- Patients (`FakePatients`, shared with `FakePatientLookup`): `p1` … `p14` have the example
  appointments `a1` … `a14` (`p2` provisional, `p3` inactive); `p15` registered, `p16` provisional
  and `p17` inactive have none. Mobiles are `01900000` + 100 + the number.
- A walk-in (`walkIn: true`) is for today only and comes back `ARRIVED`, a provisional patient too.
- Bookings and their changes are for a receptionist in their own centers and follow the rules of
  the contract, with its errors. A cancelled appointment leaves the schedule and frees its slots; the
  list returns it only when `CANCELLED` is asked for. The list gives a doctor their own appointments
  and an Org Admin who is not a doctor 403. The example appointments have the same ids in every
  center: an id alone is looked up in the center that was read last.
- Any center id gets the example data; `fake-center-empty` has no hours set.
- Doctors: `sara` split shifts; `karim` center default slot, a remainder, a slot ending at 24:00;
  `laila` fully booked; `hany` absent with an appointment to rebook; `mona` hours not set;
  `tamer` inactive with an appointment to rebook.
- Closed dates and changes of hours that would strand appointments are refused (409); a stale
  version is refused (412).
- In the browser console, `fakeScheduler.failNext('server')` fails the next call (also `network`,
  `forbidden`, `stale`, `has-appointments`, `slot-taken`, `patient-overlap`, `status-changed`,
  `not-bookable`, `patient-inactive`). The fake makes no HTTP request, so the error toast
  interceptor does not run.

```bash
npx ng lint scheduler
npx ng test scheduler --watch=false
npm run build:libs   # optional: apps import the library from source
```
