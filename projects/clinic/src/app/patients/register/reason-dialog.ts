import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ClgButton, ClgControlErrorPipe, ClgDialog, ClgInput } from '@clingrove/ui';
import { TranslocoPipe } from '@jsverse/transloco';

/** Texts of a reason dialog: "Different child" (D-4, audited) or a reactivation note. */
export interface ReasonDialogData {
  titleKey: string;
  introKey: string;
  labelKey: string;
  saveKey: string;
}

/** Asks for a required reason (≤ 500 characters); closes with it, or with nothing. */
@Component({
  selector: 'app-reason-dialog',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ClgButton,
    ClgControlErrorPipe,
    ClgDialog,
    ClgInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <clg-dialog [titleKey]="data.titleKey">
      <form
        id="reason-form"
        class="flex flex-col gap-4"
        novalidate
        autocomplete="off"
        (submit)="$event.preventDefault(); save()"
      >
        <p class="text-sm text-ink-600">{{ data.introKey | transloco }}</p>
        <clg-input
          field="reason"
          [labelKey]="data.labelKey"
          [formControl]="reason"
          [error]="reason | clgControlError"
        />
      </form>
      <ng-container clgDialogActions>
        <button clgButton type="button" data-testid="reason-cancel" (click)="ref.close()">
          {{ 'admin.actions.cancel' | transloco }}
        </button>
        <button
          clgButton
          variant="primary"
          type="submit"
          form="reason-form"
          data-testid="reason-save"
        >
          {{ data.saveKey | transloco }}
        </button>
      </ng-container>
    </clg-dialog>
  `,
})
export class ReasonDialog {
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly data = inject<ReasonDialogData>(DIALOG_DATA);

  readonly reason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(500)],
  });

  save(): void {
    this.reason.markAsTouched();
    const value = this.reason.value.trim();
    if (this.reason.invalid || !value) {
      this.reason.setErrors({ required: true });
      return;
    }
    this.ref.close(value);
  }
}
