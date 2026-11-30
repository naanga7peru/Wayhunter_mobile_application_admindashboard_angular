import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import { ApiClientService } from '../../../core/http/api-client.service';

export interface CoinOperationsReport {
  readonly mintedCoins: number;
  readonly debitedCoins: number;
  readonly currentReservedCoins: number;
  readonly releasedReservationCoins: number;
  readonly pendingVoucherRequests: number;
  readonly approvedUnissuedRequests: number;
  readonly failedIssuances: number;
  readonly reconciliationExceptionCount: number;
}

export interface CoinRuleVersionResponse {
  readonly ruleVersionId: string;
  readonly versionCode: string;
  readonly voucherCostCoins: number;
  readonly voucherReferenceLkr: number;
  readonly effectiveFromUtc: string;
  readonly effectiveUntilUtc: string | null;
  readonly createdByUserId?: string;
  readonly createdAtUtc: string;
}

export interface CoinReconciliationReport {
  readonly generatedAtUtc: string;
  readonly exceptions: readonly { readonly code: string; readonly referenceId?: string; readonly detail?: string }[];
}

@Injectable({ providedIn: 'root' })
export class AdminCoinsApiService {
  private readonly api = inject(ApiClientService);

  operations(browser = false) {
    return this.read<CoinOperationsReport>('/api/admin/coins-wallet/reports/operations', browser).pipe(
      map(report => {
        if (!report || ![
          report.mintedCoins, report.debitedCoins, report.currentReservedCoins, report.releasedReservationCoins,
          report.pendingVoucherRequests, report.approvedUnissuedRequests, report.failedIssuances,
          report.reconciliationExceptionCount,
        ].every(value => Number.isSafeInteger(value) && value >= 0)) {
          throw new Error('Invalid Coins operations report.');
        }
        return report;
      }),
    );
  }

  ruleVersions(browser = false) {
    return this.read<readonly CoinRuleVersionResponse[]>('/api/admin/coins-wallet/rule-versions', browser);
  }

  reconciliation(browser = false) {
    return this.read<CoinReconciliationReport>('/api/admin/coins-wallet/reports/reconciliation', browser);
  }

  private read<T>(path: `/api/admin/coins-wallet/${string}`, browser: boolean) {
    return browser ? this.api.getBrowserAdminRead<T>(path, 'coins.reports.read') : this.api.getAdminRead<T>(path);
  }
}
