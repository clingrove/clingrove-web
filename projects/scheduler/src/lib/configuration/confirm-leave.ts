import { ClgConfirmService } from '@clingrove/ui';
import { Observable, of } from 'rxjs';

/** Asks before unsaved changes are dropped; true when there are none. */
export function confirmLeave(confirm: ClgConfirmService, dirty: boolean): Observable<boolean> {
  return dirty
    ? confirm.ask({
        titleKey: 'scheduler.configuration.leave.title',
        messageKey: 'scheduler.configuration.leave.message',
        confirmKey: 'scheduler.configuration.leave.confirm',
        danger: true,
      })
    : of(true);
}
