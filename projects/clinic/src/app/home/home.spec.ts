import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { translocoTesting } from '../testing';
import { Home } from './home';

describe('Home', () => {
  it('shows the subtitle', async () => {
    TestBed.configureTestingModule({
      imports: [Home, translocoTesting()],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('h2')?.textContent).toBeTruthy();
  });
});
