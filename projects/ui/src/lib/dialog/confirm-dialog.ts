import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable, map } from 'rxjs';

import { ClgButton } from '../components/button.directive';
import { ClgDialog, ClgDialogService } from './dialog';

export interface ConfirmDialogData {
  titleKey: string;
  messageKey: string;
  /** Label of the confirm button. */
  confirmKey: string;
  /** Parameters of the message, e.g. the name of the row. */
  params?: Record<string, unknown>;
  /** Red confirm button, for actions that take something away (disable, deactivate). */
  danger?: boolean;
}

/** Asks before an action; closes with true on confirm, false or undefined otherwise. */
@Component({
  selector: 'clg-confirm-dialog',
  imports: [TranslocoPipe, ClgButton, ClgDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog [titleKey]="data.titleKey">
      <p data-testid="confirm-message">{{ data.messageKey | transloco: data.params }}</p>
      <ng-container clgDialogActions>
        <button clgButton type="button" data-testid="confirm-cancel" (click)="ref.close(false)">
          {{ 'common.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          type="button"
          data-testid="confirm-ok"
          [variant]="data.danger ? 'danger' : 'primary'"
          (click)="ref.close(true)"
        >
          {{ data.confirmKey | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class ClgConfirmDialog {
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<ConfirmDialogData>(DIALOG_DATA);
}

/** Opens ClgConfirmDialog: emits true once when the user confirms, false otherwise. */
@Injectable({ providedIn: 'root' })
export class ClgConfirmService {
  private readonly dialogs = inject(ClgDialogService);

  ask(data: ConfirmDialogData): Observable<boolean> {
    return this.dialogs
      .open<boolean>(ClgConfirmDialog, { data, role: 'alertdialog' })
      .closed.pipe(map((ok) => ok === true));
  }
}
