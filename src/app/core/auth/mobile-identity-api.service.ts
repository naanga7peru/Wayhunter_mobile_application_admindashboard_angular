import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { normalizeApiError } from '../http/api-error';

export interface MobileSignInRequest {
  readonly email: string;
  readonly password: string;
}

export interface MobileSignInResponse {
  readonly userId: string;
  readonly accessToken: string;
  readonly expiresAtUtc: string;
}

// The mobile identity contract does not establish an Admin browser session.
@Injectable({ providedIn: 'root' })
export class MobileIdentityApiService {
  private readonly http = inject(HttpClient);

  signIn({ email, password }: MobileSignInRequest): Observable<MobileSignInResponse> {
    return this.http
      .post<MobileSignInResponse>(
        `${environment.apiBaseUrl}/api/mobile/identity/login`,
        { email, password },
        { credentials: 'omit', redirect: 'error' },
      )
      .pipe(catchError((error: unknown) => throwError(() => normalizeApiError(error))));
  }

  revokeSession(accessToken: string): Observable<void> {
    return this.http
      .post<void>(`${environment.apiBaseUrl}/api/mobile/auth/logout`, null, {
        headers: { Authorization: `Bearer ${accessToken}` },
        credentials: 'omit',
        redirect: 'error',
      })
      .pipe(catchError((error: unknown) => throwError(() => normalizeApiError(error))));
  }
}
