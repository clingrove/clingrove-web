import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    // The desk QR code: /c/{centerToken} (LLD-PAT-02 §4.1).
    path: 'c/:centerToken',
    loadComponent: () => import('./check-in/check-in-page').then((m) => m.CheckInPage),
    title: 'Clingrove',
  },
  {
    // No center token: the QR code was not used, so only the desk can help.
    path: '**',
    loadComponent: () => import('./check-in/ask-desk').then((m) => m.AskDeskPage),
    title: 'Clingrove',
  },
];
