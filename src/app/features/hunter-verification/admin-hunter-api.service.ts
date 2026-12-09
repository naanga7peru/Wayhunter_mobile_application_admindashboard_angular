import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpEvent } from '@angular/common/http';
import { ApiClientService } from '../../core/http/api-client.service';

export interface HunterSubmissionDto {
  readonly submissionId: string;
  readonly placeName: string;
  readonly district: string;
  readonly userNameSnapshot?: string;
  readonly description: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly gpsAccuracyMeters: number | null;
  readonly locationCapturedAtUtc: string | null;
  readonly status: number;
  readonly createdAtUtc: string;
  readonly submittedAtUtc: string | null;
  readonly hasVerifiedEvidence: boolean;
  readonly canApprove: boolean;
  readonly canReject: boolean;
}

export interface HunterReviewResult extends HunterSubmissionDto {}

export interface HunterEvidenceMetadata {
  readonly type: 'photo' | 'video';
  readonly capturedAtUtc: string;
  readonly providerVerifiedAtUtc: string;
}

@Injectable({ providedIn: 'root' })
export class AdminHunterApiService {
  private readonly api = inject(ApiClientService);

  listPending(browser = false): Observable<readonly HunterSubmissionDto[]> {
    const path = '/api/admin/hunter/submissions';
    return browser ? this.api.getBrowserAdminRead(path, 'hunter.verification.read')
      : this.api.getAdminRead(path);
  }

  evidence(submissionId: string): Observable<readonly HunterEvidenceMetadata[]> {
    return this.api.getBrowserAdminRead(`/api/admin/hunter/submissions/${submissionId}/evidence`, 'hunter.verification.read');
  }

  evidenceBlob(submissionId: string, kind: 'photo' | 'video'): Observable<Blob> {
    return this.api.getBrowserAdminBlob(`/api/admin/hunter/submissions/${submissionId}/evidence/${kind}`, 'hunter.verification.read');
  }

  evidencePhotoEvents(submissionId: string): Observable<HttpEvent<Blob>> {
    return this.api.getBrowserAdminBlobEvents(
      `/api/admin/hunter/submissions/${submissionId}/evidence/photo`, 'hunter.verification.read');
  }

  evidenceVideoPath(submissionId: string): string {
    return `/api/admin/hunter/submissions/${encodeURIComponent(submissionId)}/evidence/video`;
  }

  approve(submissionId: string, reason: string): Observable<HunterReviewResult> {
    return this.api.postBrowserAdminWrite(
      `/api/admin/hunter/submissions/${submissionId}/approve`, { reason }, 'hunter.verification.write',
    );
  }

  reject(submissionId: string, reason: string): Observable<HunterReviewResult> {
    return this.api.postBrowserAdminWrite(
      `/api/admin/hunter/submissions/${submissionId}/reject`, { reason }, 'hunter.verification.write',
    );
  }
}
