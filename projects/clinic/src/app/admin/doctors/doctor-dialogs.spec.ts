import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ApplicationRef, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ClgDialogService, problemDetailsInterceptor } from '@clingrove/ui';

import { translocoTesting } from '../../testing';
import { DOCTOR } from './doctor-testing';
import { ShowIdDialog } from './doctor-dialogs';

const FULL_ID = '29001150101234';

describe('ShowIdDialog', () => {
  let backend: HttpTestingController;
  let overlay: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
  });

  afterEach(() => backend.verify());

  function open() {
    const ref = TestBed.inject(ClgDialogService).open<void>(ShowIdDialog, {
      data: { doctor: DOCTOR },
    });
    return ref;
  }

  function text(testId: string): string | undefined {
    return overlay.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  }

  async function stable() {
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('shows the masked ID by default and calls nothing', async () => {
    open();
    await stable();
    expect(text('national-id')).toBe(DOCTOR.nationalIdMasked);
    expect(text('date-of-birth')).toBeUndefined();
    backend.expectNone(() => true);
  });

  it('shows the full ID after "Show" and drops it on close', async () => {
    const ref = open();
    await stable();
    const dialog = ref.componentInstance as ShowIdDialog;
    overlay.querySelector<HTMLButtonElement>('[data-testid="reveal-id"]')!.click();
    backend
      .expectOne(`/api/v1/admin/doctors/${DOCTOR.id}/identity`)
      .flush({ doctorId: DOCTOR.id, nationalId: FULL_ID, dateOfBirth: '1990-01-15' });
    await stable();
    expect(text('national-id')).toBe(FULL_ID);
    expect(text('date-of-birth')).toBeTruthy();

    ref.close();
    await stable();
    expect(dialog.identity()).toBeNull();
    expect(overlay.textContent).not.toContain(FULL_ID);
  });

  it('"Hide" goes back to the masked ID', async () => {
    const ref = open();
    await stable();
    (ref.componentInstance as ShowIdDialog).reveal();
    backend
      .expectOne(`/api/v1/admin/doctors/${DOCTOR.id}/identity`)
      .flush({ doctorId: DOCTOR.id, nationalId: FULL_ID, dateOfBirth: '1990-01-15' });
    await stable();
    overlay.querySelector<HTMLButtonElement>('[data-testid="hide-id"]')!.click();
    await stable();
    expect(text('national-id')).toBe(DOCTOR.nationalIdMasked);
    ref.close();
  });
});
