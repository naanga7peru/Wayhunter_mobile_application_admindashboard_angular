import { HttpClient, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { DestroyRef, DOCUMENT, inject, Injectable, Injector, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, from, Observable, switchMap, timeout } from 'rxjs';
import { hasInitiatingAdminAccess } from './admin-write-context';

export interface AdminBrowserSession {
  readonly userId: string;
  readonly expiresAtUtc: string;
  readonly permissions: readonly string[];
}

export type AdminAuthResult = 'signed-in' | 'invalid' | 'unauthorized' | 'throttled' | 'unavailable';

export interface AdvertisementDraftInput {
  readonly title: string;
  readonly imageUrl: string;
  readonly destinationUrl: string | null;
  readonly startAtUtc: string;
  readonly endAtUtc: string;
  readonly placement: number;
}

export const advertisementDraftPermission = 'advertisements.draft.create';
export const advertisementStatusPermission = 'advertisements.status.write';
export const redemptionWritePermission = 'redemptions.request.write';

export type RedemptionDecision = 'approve' | 'reject';
export interface RedemptionActionResult {
  readonly requestId: string;
  readonly status: number;
}

const endpoint = '/api/admin/auth';
const csrfHeader = 'X-Wayhunter-CSRF';
const options = { observe: 'response', withCredentials: true } as const;

@Injectable({ providedIn: 'root' })
export class AdminBrowserAuthService {
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly currentSession = signal<AdminBrowserSession | null>(null);
  private readonly available = signal(false);
  private csrf: string | null = null;
  private verification?: Promise<boolean>;
  private timer?: ReturnType<typeof setTimeout>;
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private signingOut = false;
  private logoutToken: string | null = null;
  private revision = 0;

  readonly session = this.currentSession.asReadonly();
  readonly ready = this.available.asReadonly();

  invalidateReadSession(session: AdminBrowserSession): void {
    if (this.currentSession() === session) this.clear();
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  private get http(): HttpClient {
    return this.injector.get(HttpClient);
  }

  verify(): Promise<boolean> {
    if (this.document.location?.protocol !== 'https:' || this.signingOut || this.logoutToken) {
      return Promise.resolve(false);
    }
    this.verification ??= this.readSession(this.revision).finally(() => {
      this.verification = undefined;
    });
    return this.verification;
  }

  async login(email: string, password: string): Promise<AdminAuthResult> {
    if (!this.ready() || !this.csrf || this.signingOut) return 'unavailable';
    const csrf = this.csrf;
    this.clear();
    await this.verification;
    try {
      await firstValueFrom(this.http.post(`${endpoint}/login`, { email, password }, {
        ...options, headers: { [csrfHeader]: csrf },
      }).pipe(timeout(10_000)));
    } catch (error) {
      await this.verify();
      switch (error instanceof HttpErrorResponse ? error.status : 0) {
        case 400:
        case 401: return 'invalid';
        case 403: return 'unauthorized';
        case 429: return 'throttled';
        default: return 'unavailable';
      }
    }
    if (await this.verify()) return 'signed-in';
    return this.ready() ? 'unauthorized' : 'unavailable';
  }

  async logout(): Promise<boolean> {
    if (this.signingOut) return false;
    this.signingOut = true;
    this.logoutToken ??= this.csrf;
    this.clear();
    try {
      if (!this.logoutToken) return false;
      await firstValueFrom(this.http.post(`${endpoint}/logout`, null, {
        ...options, headers: { [csrfHeader]: this.logoutToken },
      }).pipe(timeout(10_000)));
      this.logoutToken = null;
      return true;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.logoutToken = null;
        return true;
      }
      return false;
    } finally {
      this.signingOut = false;
    }
  }

  async createAdvertisementDraft(draft: AdvertisementDraftInput, operation: string, actor: string): Promise<void> {
    const verified = await this.verify();
    const session = this.session();
    if (!verified || !hasInitiatingAdminAccess(session, actor, advertisementDraftPermission) || !this.csrf) {
      throw new HttpErrorResponse({ status: 403 });
    }
    await firstValueFrom(this.http.post('/api/admin/advertisements/drafts', draft, {
      ...options,
      headers: { [csrfHeader]: this.csrf, 'Idempotency-Key': operation },
    }).pipe(timeout(10_000)));
  }

  async createAdvertisementDraftMultipart(form: FormData, operation: string, actor: string): Promise<void> {
    const verified = await this.verify();
    const session = this.session();
    if (!verified || !hasInitiatingAdminAccess(session, actor, advertisementDraftPermission) || !this.csrf) throw new HttpErrorResponse({ status: 403 });
    await firstValueFrom(this.http.post('/api/admin/advertisements/drafts', form, { headers: { [csrfHeader]: this.csrf, 'Idempotency-Key': operation, 'X-Wayhunter-Actor': actor } }).pipe(timeout(30_000)));
  }

  async changeAdvertisementStatus(id: string, expectedStatus: 0 | 1 | 2 | 3, status: 1 | 2 | 3,
    operation: string, actor: string): Promise<void> {
    const verified = await this.verify();
    const session = this.session();
    if (!verified || !hasInitiatingAdminAccess(session, actor, advertisementStatusPermission) || !this.csrf) {
      throw new HttpErrorResponse({ status: 403 });
    }
    await firstValueFrom(this.http.patch(`/api/admin/advertisements/${id}/status`, { status }, {
      ...options,
      headers: { [csrfHeader]: this.csrf, 'Idempotency-Key': operation, 'X-Wayhunter-Actor': actor },
    }).pipe(timeout(10_000)));
  }

  async changeRedemption(requestId: string, actor: string,
    action: { kind: RedemptionDecision; decisionId: string; reason: string } | { kind: 'issue' },
  ): Promise<RedemptionActionResult> {
    const verified = await this.verify();
    const session = this.session();
    if (!verified || !hasInitiatingAdminAccess(session, actor, redemptionWritePermission) || !this.csrf) {
      throw new HttpErrorResponse({ status: 403 });
    }
    const body = action.kind === 'issue' ? null : { decisionId: action.decisionId, reason: action.reason };
    return firstValueFrom(this.http.post<RedemptionActionResult>(`/api/admin/coins-wallet/vouchers/requests/${requestId}/${action.kind}`, body, {
      withCredentials: true,
      headers: { [csrfHeader]: this.csrf, 'X-Wayhunter-Actor': actor },
    }).pipe(timeout(10_000)));
  }

  postBrowserAdminWrite<T>(path: `/api/admin/${string}`, body: object, permission: string): Observable<T> {
    return from(this.verify()).pipe(switchMap(verified => {
        const session = this.session();
        if (!verified || !session?.permissions.includes(permission) || !this.csrf ||
            Date.parse(session.expiresAtUtc) <= Date.now()) {
          throw new HttpErrorResponse({ status: 403 });
        }
        return this.http.post<T>(path, body, {
          withCredentials: true,
          headers: { [csrfHeader]: this.csrf! },
        }).pipe(timeout(10_000));
      }));
  }

  private async readSession(revision: number): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.get<AdminBrowserSession>(`${endpoint}/session`, options).pipe(timeout(10_000)),
      );
      if (revision !== this.revision) return false;
      return this.accept(response);
    } catch (error) {
      if (revision !== this.revision) return false;
      this.clear();
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        this.csrf = error.headers.get(csrfHeader);
        this.available.set(Boolean(this.csrf));
      }
      return false;
    }
  }

  private accept(response: HttpResponse<AdminBrowserSession>): boolean {
    const session = response.body;
    const csrf = response.headers.get(csrfHeader);
    const remaining = Date.parse(session?.expiresAtUtc ?? '') - Date.now();
    this.clear();
    if (!csrf || !session?.userId || !Number.isFinite(remaining) || remaining <= 0 ||
        !Array.isArray(session.permissions) || !session.permissions.every(key => typeof key === 'string')) {
      return false;
    }
    this.csrf = csrf;
    this.available.set(true);
    this.currentSession.set(session);
    this.expiryTimer = setTimeout(() => {
      if (this.currentSession() === session) this.currentSession.set(null);
    }, Math.min(remaining, 2_147_483_647));
    this.timer = setTimeout(async () => {
      if (!await this.verify() && this.router.url.split('/')[1] === 'admin') {
        await this.router.navigateByUrl('/login', { replaceUrl: true });
      }
    }, Math.min(remaining, 30_000));
    return true;
  }

  private clear(): void {
    this.revision++;
    clearTimeout(this.timer);
    clearTimeout(this.expiryTimer);
    this.csrf = null;
    this.currentSession.set(null);
    this.available.set(false);
  }
}
