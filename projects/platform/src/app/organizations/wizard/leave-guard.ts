import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ClgButton, ClgDialog, ClgDialogService } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';
import { map } from 'rxjs';

/** "Leave without saving?" — true to leave. */
@Component({
  selector: 'app-confirm-leave',
  imports: [ClgDialog, ClgButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog titleKey="organizations.wizard.leave.title">
      <p>{{ 'organizations.wizard.leave.message' | transloco }}</p>
      <ng-container clgDialogActions>
        <button type="button" clgButton data-testid="stay" (click)="ref.close(false)">
          {{ 'organizations.wizard.leave.stay' | transloco }}
        </button>
        <button
          type="button"
          clgButton
          class="border-red-700 text-red-800 hover:bg-red-50"
          data-testid="leave"
          (click)="ref.close(true)"
        >
          {{ 'organizations.wizard.leave.leave' | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class ConfirmLeave {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Asks before leaving a page with unsaved changes (in-app navigation). */
export const confirmLeaveGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => {
  if (!component.hasUnsavedChanges()) {
    return true;
  }
  return inject(ClgDialogService)
    .open<boolean>(ConfirmLeave)
    .closed.pipe(map((leave) => leave === true));
};
