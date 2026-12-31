import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SKIP_ERROR_TOAST } from '@clingrove/ui';
import { Observable } from 'rxjs';

import { ReadOptions, SchedulerApi } from './scheduler-api';
import {
  Absence,
  AppointmentDetails,
  AppointmentListQuery,
  AppointmentPage,
  AppointmentSearchRequest,
  AppointmentSearchResult,
  AppointmentType,
  BookAppointment,
  CancelReason,
  CenterConfig,
  ClosedDate,
  DoctorHours,
  EditAppointment,
  LocalDate,
  MoveAppointment,
  NewAppointmentType,
  Rebooking,
  Schedule,
} from './scheduler.models';

/** Scheduling API base, same origin through the gateway. */
export const SCHEDULING_API = '/api/v1/scheduling';

/** The pages show these errors themselves (412 → reload, 409 → affected count, field errors). */
function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/** Marks an automatic refresh for the server, and keeps its failure quiet. */
function readOptions(params: HttpParams, { refresh = false }: ReadOptions = {}) {
  return refresh ? { params: params.set('refresh', true), context: quiet() } : { params };
}

/** Path of a resource; every part is an ID, a date or a fixed word. */
function url(...parts: string[]): string {
  return [SCHEDULING_API, ...parts.map(encodeURIComponent)].join('/');
}

function ifMatch(version: number): Record<string, string> {
  return { 'If-Match': `"${version}"` };
}

@Injectable({ providedIn: 'root' })
export class HttpSchedulerApi extends SchedulerApi {
  private readonly http = inject(HttpClient);

  override centerConfig(centerId: string): Observable<CenterConfig> {
    return this.http.get<CenterConfig>(url('centers', centerId, 'configuration'));
  }

  override saveCenterConfig(config: CenterConfig): Observable<CenterConfig> {
    const { centerId, defaultSlotMinutes, days, version } = config;
    return this.http.put<CenterConfig>(
      url('centers', centerId, 'configuration'),
      { defaultSlotMinutes, days },
      { headers: ifMatch(version), context: quiet() },
    );
  }

  override closedDates(centerId: string): Observable<ClosedDate[]> {
    return this.http.get<ClosedDate[]>(url('centers', centerId, 'closed-dates'));
  }

  override addClosedDate(centerId: string, date: LocalDate): Observable<ClosedDate> {
    return this.http.post<ClosedDate>(
      url('centers', centerId, 'closed-dates'),
      { date },
      { context: quiet() },
    );
  }

  override removeClosedDate(centerId: string, date: LocalDate): Observable<void> {
    return this.http.delete<void>(url('centers', centerId, 'closed-dates', date), {
      context: quiet(),
    });
  }

  override doctorHours(doctorId: string, centerId: string): Observable<DoctorHours> {
    return this.http.get<DoctorHours>(url('doctors', doctorId, 'centers', centerId, 'hours'));
  }

  override saveDoctorHours(hours: DoctorHours): Observable<DoctorHours> {
    const { doctorId, centerId, slotMinutes, days, version } = hours;
    return this.http.put<DoctorHours>(
      url('doctors', doctorId, 'centers', centerId, 'hours'),
      { slotMinutes, days },
      { headers: ifMatch(version), context: quiet() },
    );
  }

  override addAbsence({ doctorId, centerId, date }: Absence): Observable<Absence> {
    return this.http.post<Absence>(
      url('doctors', doctorId, 'centers', centerId, 'absences'),
      { date },
      { context: quiet() },
    );
  }

  override removeAbsence({ doctorId, centerId, date }: Absence): Observable<void> {
    return this.http.delete<void>(url('doctors', doctorId, 'centers', centerId, 'absences', date), {
      context: quiet(),
    });
  }

  override rebooking(centerId: string, options?: ReadOptions): Observable<Rebooking> {
    return this.http.get<Rebooking>(
      url('centers', centerId, 'rebooking'),
      readOptions(new HttpParams(), options),
    );
  }

  override schedule(
    centerId: string,
    from: LocalDate,
    to: LocalDate,
    options?: ReadOptions,
  ): Observable<Schedule> {
    const params = new HttpParams().set('centerId', centerId).set('from', from).set('to', to);
    return this.http.get<Schedule>(url('schedule'), readOptions(params, options));
  }

  override searchAppointments(
    request: AppointmentSearchRequest,
  ): Observable<AppointmentSearchResult[]> {
    return this.http.post<AppointmentSearchResult[]>(url('appointments', 'search'), request, {
      context: quiet(),
    });
  }

  override appointmentTypes(): Observable<AppointmentType[]> {
    return this.http.get<AppointmentType[]>(url('appointment-types'));
  }

  override addAppointmentType(type: NewAppointmentType): Observable<AppointmentType> {
    const { nameAr, nameEn, slots, active } = type;
    return this.http.post<AppointmentType>(
      url('appointment-types'),
      { nameAr, nameEn, slots, active },
      { context: quiet() },
    );
  }

  override saveAppointmentType(type: AppointmentType): Observable<AppointmentType> {
    const { id, nameAr, nameEn, slots, active, version } = type;
    return this.http.put<AppointmentType>(
      url('appointment-types', id),
      { nameAr, nameEn, slots, active },
      { headers: ifMatch(version), context: quiet() },
    );
  }

  override bookAppointment(appointment: BookAppointment): Observable<AppointmentDetails> {
    return this.http.post<AppointmentDetails>(url('appointments'), appointment, {
      context: quiet(),
    });
  }

  override appointment(id: string): Observable<AppointmentDetails> {
    // The details dialog shows a failure itself: a message, or it closes when the appointment is gone.
    return this.http.get<AppointmentDetails>(url('appointments', id), { context: quiet() });
  }

  override editAppointment(
    id: string,
    version: number,
    { doctorId, date, start, typeId, slots }: EditAppointment,
  ): Observable<AppointmentDetails> {
    return this.http.put<AppointmentDetails>(
      url('appointments', id),
      { doctorId, date, start, typeId, slots },
      { headers: ifMatch(version), context: quiet() },
    );
  }

  override checkIn(id: string, version: number): Observable<AppointmentDetails> {
    return this.change(id, version, 'check-in', null);
  }

  override cancelAppointment(
    id: string,
    version: number,
    reason: CancelReason,
  ): Observable<AppointmentDetails> {
    return this.change(id, version, 'cancel', { reason });
  }

  override moveAppointment(
    id: string,
    version: number,
    { doctorId, date, start }: MoveAppointment,
  ): Observable<AppointmentDetails> {
    return this.change(id, version, 'move', { doctorId, date, start });
  }

  override listAppointments(query: AppointmentListQuery): Observable<AppointmentPage> {
    return this.http.post<AppointmentPage>(url('appointments', 'list'), query, {
      context: quiet(),
    });
  }

  private change(
    id: string,
    version: number,
    action: 'check-in' | 'cancel' | 'move',
    body: object | null,
  ): Observable<AppointmentDetails> {
    return this.http.post<AppointmentDetails>(url('appointments', id, action), body, {
      headers: ifMatch(version),
      context: quiet(),
    });
  }
}
