import { DatePipe } from '@angular/common';
import { Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { HttpEventType } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { AdminReadBlockedError } from '../../core/http/api-client.service';
import { ApiError } from '../../core/http/api-error';
import { AdminHunterApiService, HunterSubmissionDto, HunterEvidenceMetadata } from './admin-hunter-api.service';

const queueMessages = {
  loading: 'Loading verification applications…',
  empty: 'No applications have been submitted.',
  unavailable: 'Verification queue unavailable. Protected Admin access and Hunter Verification APIs are required.',
  error: 'Verification applications could not be loaded.',
  unauthorized: 'Access denied. Your session does not have access to verification applications.',
  ready: 'Pending applications loaded.',
  'no-results': 'No applications match the current filters.',
} as const;

@Component({
  standalone: true,
  selector: 'wayhunter-hunter-verification-page',
  imports: [DatePipe],
  templateUrl: './hunter-verification.page.html',
  styleUrl: './hunter-verification.page.scss',
})
export class HunterVerificationPage {
  protected readonly stages = ['Pending review', 'Under review', 'Approved', 'Rejected'];
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly live = this.route?.parent?.routeConfig?.path === 'admin';
  protected readonly queueState = signal<keyof typeof queueMessages>('unavailable');
  protected readonly queueMessages = queueMessages;
  protected readonly statuses = ['Draft', 'Pending review', 'Held', 'Approved', 'Rejected'];
  protected readonly pageSize = 20;
  protected readonly page = signal(0);
  protected readonly query = signal('');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly evidenceState = signal<'idle' | 'loading' | 'ready' | 'missing' | 'unauthorized' | 'error'>('idle');
  protected readonly photoState = signal<'idle' | 'loading' | 'ready' | 'missing' | 'unauthorized' | 'error'>('idle');
  protected readonly videoState = signal<'idle' | 'loading' | 'ready' | 'missing' | 'unauthorized' | 'error'>('idle');
  protected readonly evidenceMeta = signal<readonly HunterEvidenceMetadata[]>([]);
  protected readonly photoUrl = signal<string | null>(null);
  protected readonly videoUrl = signal<string | null>(null);
  protected readonly photoProgress = signal<number | null>(null);
  private evidenceRequest = 0;
  private evidenceSubscriptions: Subscription[] = [];
  private videoTimeout: ReturnType<typeof setTimeout> | undefined;
  protected readonly decisionMessage = signal('');
  protected readonly decisionBusy = signal(false);
  protected readonly selected = computed(() =>
    this.queueState() === 'ready' ? this.rows().find(row => row.submissionId === this.selectedId()) : undefined,
  );
  private readonly rows = signal<readonly HunterSubmissionDto[]>([]);
  protected readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.rows().filter(row =>
      [row.placeName, row.district, row.submissionId].some(value => value.toLowerCase().includes(query)),
    );
  });
  protected readonly visible = computed(() =>
    this.filtered().slice(this.page() * this.pageSize, (this.page() + 1) * this.pageSize),
  );

  ngOnInit(): void {
    if (this.live) this.refreshQueue();
  }

  ngOnDestroy(): void { this.clearEvidence(); }

  private clearEvidence(): void {
    this.evidenceRequest++;
    for (const subscription of this.evidenceSubscriptions) subscription.unsubscribe();
    this.evidenceSubscriptions = [];
    if (this.videoTimeout) clearTimeout(this.videoTimeout);
    this.videoTimeout = undefined;
    if (this.photoUrl()) URL.revokeObjectURL(this.photoUrl()!);
    this.photoUrl.set(null);
    this.videoUrl.set(null);
    this.photoProgress.set(null);
    this.evidenceMeta.set([]);
    this.evidenceState.set('idle');
    this.photoState.set('idle');
    this.videoState.set('idle');
  }

  protected selectApplication(id: string): void {
    if (this.selectedId() === id && this.evidenceState() !== 'error' &&
        this.photoState() !== 'error' && this.videoState() !== 'error') return;
    this.clearEvidence();
    this.selectedId.set(id);
    const request = this.evidenceRequest;
    this.evidenceState.set('loading');
    const api = this.injector.get(AdminHunterApiService);
    const metadataSubscription = api.evidence(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        if (request !== this.evidenceRequest) return;
        this.evidenceMeta.set(items);
        if (!items.length) { this.evidenceState.set('missing'); return; }
        this.evidenceState.set('ready');
        if (items.some(item => item.type === 'photo')) {
          this.photoState.set('loading');
          const photoSubscription = api.evidencePhotoEvents(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: event => {
              if (request !== this.evidenceRequest) return;
              if (event.type === HttpEventType.DownloadProgress && event.total) {
                this.photoProgress.set(Math.min(99, Math.floor(100 * event.loaded / event.total)));
              }
              if (event.type === HttpEventType.Response) {
                if (!event.body || event.body.type !== 'image/jpeg') { this.photoState.set('error'); return; }
                this.photoUrl.set(URL.createObjectURL(event.body));
                this.photoProgress.set(100);
                this.photoState.set('ready');
              }
            },
            error: error => { if (request === this.evidenceRequest) this.photoState.set(this.evidenceError(error)); },
          });
          this.evidenceSubscriptions.push(photoSubscription);
        } else this.photoState.set('missing');

        if (items.some(item => item.type === 'video')) {
          this.videoState.set('loading');
          this.videoUrl.set(api.evidenceVideoPath(id));
          this.videoTimeout = setTimeout(() => {
            if (request === this.evidenceRequest && this.videoState() === 'loading') {
              this.videoUrl.set(null);
              this.videoState.set('error');
            }
          }, 45_000);
        } else this.videoState.set('missing');
      },
      error: error => { if (request === this.evidenceRequest) this.evidenceState.set(this.evidenceError(error)); },
    });
    this.evidenceSubscriptions.push(metadataSubscription);
  }

  protected videoReady(id: string): void {
    if (this.selectedId() !== id) return;
    if (this.videoTimeout) clearTimeout(this.videoTimeout);
    this.videoTimeout = undefined;
    this.videoState.set('ready');
  }

  protected videoFailed(id: string): void {
    if (this.selectedId() !== id) return;
    if (this.videoTimeout) clearTimeout(this.videoTimeout);
    this.videoTimeout = undefined;
    this.videoUrl.set(null);
    this.videoState.set('error');
  }

  private evidenceError(error: unknown): 'missing' | 'unauthorized' | 'error' {
    const status = error instanceof HttpErrorResponse || error instanceof ApiError ? error.status : 0;
    return status === 404 ? 'missing' : status === 401 || status === 403 ? 'unauthorized' : 'error';
  }

  protected refreshQueue(): void {
    this.clearEvidence();
    this.selectedId.set(null);
    this.rows.set([]);
    this.page.set(0);
    this.queueState.set('loading');
    this.injector.get(AdminHunterApiService).listPending(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.rows.set(rows);
        this.queueState.set(rows.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => {
        if (error instanceof AdminReadBlockedError ||
            (error instanceof ApiError && [401, 403].includes(error.status))) {
          this.queueState.set('unauthorized');
        } else {
          this.queueState.set(error instanceof ApiError && error.status === 503 ? 'unavailable' : 'error');
        }
      },
    });
  }

  protected search(value: string): void {
    this.page.set(0);
    this.query.set(value);
  }

  protected decide(kind: 'approve' | 'reject', reason: string): void {
    const application = this.selected();
    const trimmedReason = reason.trim();
    if (!application || this.decisionBusy() ||
        (kind === 'approve' && !application.canApprove) ||
        (kind === 'reject' && !application.canReject) ||
        (kind === 'reject' && !trimmedReason)) {
      this.decisionMessage.set(kind === 'reject' && !trimmedReason ? 'Enter a reason before rejecting.' : '');
      return;
    }
    this.decisionBusy.set(true);
    this.decisionMessage.set('Saving Admin decision…');
    const action = kind === 'approve'
      ? this.injector.get(AdminHunterApiService).approve(application.submissionId, trimmedReason)
      : this.injector.get(AdminHunterApiService).reject(application.submissionId, trimmedReason);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.decisionMessage.set(`${result.placeName} was ${kind === 'approve' ? 'approved' : 'rejected'} by the backend.`);
        this.selectedId.set(null);
        this.decisionBusy.set(false);
        this.refreshQueue();
      },
      error: (error: unknown) => {
        this.decisionMessage.set(error instanceof ApiError && error.status === 403
          ? 'Your account is not authorized to review Hunter submissions.'
          : 'The backend could not save this decision. Refresh and check the submission status.');
        this.decisionBusy.set(false);
      },
    });
  }
}
