import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, Injector, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { of, switchMap } from 'rxjs';
import { adminReadState } from '../../core/http/admin-read-state';
import { AdminNotificationsApiService } from './data-access/admin-notifications-api.service';
import { NotificationJobReceipt } from './models/notification-actions';

@Component({
  standalone: true,
  selector: 'wayhunter-notifications-page',
  imports: [DatePipe],
  templateUrl: './notifications.page.html',
  styleUrl: './notifications.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsPage {
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly injector = inject(Injector);
  protected readonly selected = signal<NotificationJobReceipt | null>(null);
  protected readonly jobStates = ['Scheduled', 'Published', 'Cancelled'] as const;
  protected readonly messages = {
    loading: 'Loading notification data…',
    denied: 'Access denied. Your session cannot read these notifications.',
    unavailable: 'Notification history is unavailable.',
    error: 'Notification data could not be loaded.',
  };
  protected readonly history = toSignal(
    this.route?.parent?.routeConfig?.path === 'admin'
      ? adminReadState(this.injector.get(AdminNotificationsApiService).listHistory())
      : of({ kind: 'unavailable' } as const),
    { requireSync: true },
  );
  protected readonly summary = toSignal(toObservable(this.selected).pipe(
    switchMap(job => job
      ? adminReadState(this.injector.get(AdminNotificationsApiService).getDeliverySummary(job.jobId, true))
      : of(null)),
  ));
}
