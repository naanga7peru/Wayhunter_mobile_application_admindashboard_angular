import { inject, Injectable } from '@angular/core';
import { ApiClientService } from '../../core/http/api-client.service';

export interface AdminUserEntry {
  readonly userId: string;
  readonly displayName: string;
  readonly status: 0 | 1 | 2 | 3;
  readonly createdAtUtc: string;
  readonly isVerified?: boolean;
}

export interface AdminUserPage {
  readonly items: readonly AdminUserEntry[];
  readonly hasNext: boolean;
}

export interface AdminUserQuery {
  readonly page: number;
  readonly userId: string;
  readonly status: string;
}

@Injectable({ providedIn: 'root' })
export class AdminUsersApiService {
  private readonly api = inject(ApiClientService);

  list({ page, userId, status }: AdminUserQuery) {
    const query = new URLSearchParams({ page: String(page) });
    if (userId) query.set('userId', userId);
    if (status) query.set('status', status);
    return this.api.getBrowserAdminRead<AdminUserPage>(`/api/admin/users?${query}`, 'users.directory.read');
  }

  changeStatus(userId: string, action: 'suspend' | 'reactivate') {
    return this.api.postBrowserAdminWrite<{ userId: string; status: 1 | 2 }>(
      `/api/admin/users/${userId}/${action}`, {}, 'users.moderation.write');
  }
}
