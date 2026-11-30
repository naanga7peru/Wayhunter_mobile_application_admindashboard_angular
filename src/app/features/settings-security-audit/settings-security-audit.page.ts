import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiClientService } from '../../core/http/api-client.service';
import { adminCatalogMessages, adminCatalogRead } from '../../core/http/admin-catalog-read';
import { AdminBrowserAuthService } from '../../core/auth/admin-browser-auth.service';

type ResourceState = 'unavailable' | 'loading' | 'empty' | 'error' | 'no-results';

const resourceMessages: Record<ResourceState, string> = {
  unavailable: 'This information is unavailable until a protected Admin contract and trusted authorization are provided.',
  loading: 'The requested information is loading.',
  empty: 'The authorized request returned no records.',
  error: 'The request failed. No settings or security operation was completed.',
  'no-results': 'No records match the selected filters.',
};

@Component({
  standalone: true,
  imports: [DatePipe],
  selector: 'wayhunter-settings-security-audit-page',
  templateUrl: './settings-security-audit.page.html',
  styleUrl: './settings-security-audit.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsAuditPage {
  protected readonly live = inject(ActivatedRoute, { optional: true })?.parent?.routeConfig?.path === 'admin';
  protected readonly currentSession = this.live ? inject(AdminBrowserAuthService).session : null;
  private readonly api = this.live ? inject(ApiClientService) : null;
  protected readonly auditRevision = signal(0);
  protected readonly auditMessages = { ...adminCatalogMessages, unavailable: 'Your audit history is unavailable.' };
  protected readonly ownAudit = adminCatalogRead('settings.audit.own.read', () => {
    this.auditRevision();
    return this.api ? () => this.api!.getBrowserAdminRead<
      readonly { action: string; occurredAtUtc: string }[]
    >('/api/admin/settings/audit/own', 'settings.audit.own.read') : null;
  });
  protected refreshAudit(): void {
    this.auditRevision.update(revision => revision + 1);
  }

  protected readonly resourceMessages = resourceMessages;
  protected readonly settingsState: ResourceState = 'unavailable';
  protected readonly sessionsState: ResourceState = 'unavailable';
  protected readonly auditState: ResourceState = 'unavailable';
}
