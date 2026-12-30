import { CdkDialogContainer, Dialog, DialogConfig, DialogRef } from '@angular/cdk/dialog';
import { ComponentType } from '@angular/cdk/portal';
import { ChangeDetectionStrategy, Component, Injectable, inject, input } from '@angular/core';
import { LanguageService } from '@clingrove/i18n';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Opens dialogs with the CDK (focus trap, Escape, backdrop) in the active text direction.
 * The opened component usually wraps its content in <clg-dialog>.
 * Apps import '@angular/cdk/overlay-prebuilt.css' in their styles.
 */
@Injectable({ providedIn: 'root' })
export class ClgDialogService {
  private readonly dialog = inject(Dialog);
  private readonly language = inject(LanguageService);

  open<R, D = unknown, C = unknown>(
    component: ComponentType<C>,
    config: DialogConfig<D, DialogRef<R, C>> = {},
  ): DialogRef<R, C> {
    return this.dialog.open<R, D, C>(component, {
      direction: this.language.direction(),
      backdropClass: ['cdk-overlay-dark-backdrop'],
      panelClass: ['clg-dialog-panel'],
      maxWidth: '32rem',
      // A margin on both sides on a phone.
      width: 'calc(100% - 2rem)',
      ariaModal: true,
      ...config,
    });
  }

  closeAll(): void {
    this.dialog.closeAll();
  }
}

/**
 * Dialog frame: title, close button, body and an actions row (`[clgDialogActions]`). The title
 * names the CDK's container, which has the dialog (or alertdialog) role and the focus.
 */
@Component({
  selector: 'clg-dialog',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="flex flex-col gap-4 rounded-lg bg-surface p-4 shadow-xl sm:p-6">
      <header class="flex items-start gap-4">
        <h2 class="flex-1 text-xl text-forest-700" [id]="titleId">
          {{ titleKey() | transloco }}
        </h2>
        <button
          type="button"
          class="-my-2 -me-2 min-h-10 min-w-10 rounded-md px-2 text-xl dense:m-0 dense:min-h-0 dense:min-w-0 leading-none text-ink-600 hover:bg-ink-100 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-forest-700"
          data-testid="dialog-close"
          [attr.aria-label]="'common.actions.close' | transloco"
          (click)="ref?.close()"
        >
          ×
        </button>
      </header>
      <div class="text-sm text-ink-700"><ng-content /></div>
      <footer class="flex justify-end gap-2">
        <ng-content select="[clgDialogActions]" />
      </footer>
    </section>
  `,
})
export class ClgDialog {
  private static nextId = 0;
  readonly titleKey = input.required<string>();
  protected readonly titleId = `clg-dialog-title-${ClgDialog.nextId++}`;
  protected readonly ref = inject(DialogRef, { optional: true });

  constructor() {
    const container = this.ref?.containerInstance;
    if (container instanceof CdkDialogContainer) {
      container._addAriaLabelledBy(this.titleId);
    }
  }
}
