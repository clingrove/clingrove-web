import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { apiTokenInterceptor } from './api-token.interceptor';
import { AuthService } from './auth.service';

describe('apiTokenInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([apiTokenInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { accessToken: () => of('token-123') } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('adds the bearer token to /api/x', () => {
    http.get('/api/x').subscribe();
    const req = backend.expectOne('/api/x');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-123');
    req.flush({});
  });

  it('adds the bearer token to an absolute same-origin /api/ URL', () => {
    const url = `${location.origin}/api/x`;
    http.get(url).subscribe();
    const req = backend.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-123');
    req.flush({});
  });

  it('does not add it to https://other.example/x', () => {
    http.get('https://other.example/x').subscribe();
    const req = backend.expectOne('https://other.example/x');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('does not add it to another origin under /api/', () => {
    http.get('https://other.example/api/x').subscribe();
    const req = backend.expectOne('https://other.example/api/x');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('does not add it to same-origin paths outside /api/', () => {
    http.get('/assets/config.json').subscribe();
    const req = backend.expectOne('/assets/config.json');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });
});
