import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, Injector, signal } from '@angular/core';
import { adminCatalogMessages, adminCatalogRead } from '../../core/http/admin-catalog-read';
import { ActivatedRoute } from '@angular/router';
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
  protected readonly selection = signal<NotificationJobReceipt | null>(null);
  protected readonly jobStates = ['Scheduled', 'Published', 'Cancelled'] as const;
  protected readonly live = this.route?.parent?.routeConfig?.path === 'admin';
  protected readonly readRevision = signal(0);
  protected readonly incrementRevision = (revision: number): number => revision + 1;
  protected readonly messages = {
    ...adminCatalogMessages,
    idle: 'Notification history is unavailable.',
    unavailable: 'Notification history is unavailable.',
    denied: 'Access denied. Your session cannot read these notifications.',
    error: 'Notification data could not be loaded.',
  };
  protected readonly history = adminCatalogRead('notifications.summary.read', () => {
    this.readRevision();
    return this.live ? () => this.injector.get(AdminNotificationsApiService).listHistory() : null;
  });
  protected readonly selected = computed(() => {
    const history = this.history();
    return history.kind === 'ready'
      ? history.data.find(job => job.jobId === this.selection()?.jobId) ?? null
      : null;
  });

  protected readonly summary = adminCatalogRead('notifications.summary.read', () => {
    this.readRevision();
    const job = this.selected();
    return this.live && job
      ? () => this.injector.get(AdminNotificationsApiService).getDeliverySummary(job.jobId, true)
      : null;
  }, true);
}
