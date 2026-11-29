import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/http/api-client.service';

export interface HunterSubmissionDto {
  readonly submissionId: string;
  readonly placeName: string;
  readonly district: string;
  readonly status: number;
  readonly createdAtUtc: string;
  readonly submittedAtUtc: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminHunterApiService {
  private readonly api = inject(ApiClientService);

  listPending(browser = false): Observable<readonly HunterSubmissionDto[]> {
    const path = '/api/admin/hunter/submissions';
    return browser ? this.api.getBrowserAdminRead(path, 'hunter.verification.read')
      : this.api.getAdminRead(path);
  }
}
