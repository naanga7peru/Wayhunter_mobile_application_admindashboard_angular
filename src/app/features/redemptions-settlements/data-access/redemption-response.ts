import type { RedemptionActionResult, RedemptionDecision } from '../../../core/auth/admin-browser-auth.service';

/** Never report a Coins debit or reservation release for an unexpected API outcome. */
export function confirmsRedemptionDecision(
  requestId: string, action: RedemptionDecision, result: RedemptionActionResult,
): boolean {
  return result.requestId.toLowerCase() === requestId.toLowerCase() &&
    result.status === (action === 'approve' ? 2 : 3);
}

export function matchesRedemptionRequest(requestId: string, result: RedemptionActionResult): boolean {
  return result.requestId.toLowerCase() === requestId.toLowerCase();
}
