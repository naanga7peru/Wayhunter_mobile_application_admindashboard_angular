import { confirmsRedemptionDecision, matchesRedemptionRequest } from './redemption-response';

const id = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const other = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';

describe('server-confirmed voucher outcomes', () => {
  it('requires the exact intended request and status for approval or rejection', () => {
    expect(confirmsRedemptionDecision(id, 'approve', { requestId: id, status: 2 })).toBe(true);
    expect(confirmsRedemptionDecision(id, 'reject', { requestId: id, status: 3 })).toBe(true);
    expect(confirmsRedemptionDecision(id, 'approve', { requestId: id, status: 3 })).toBe(false);
    expect(confirmsRedemptionDecision(id, 'reject', { requestId: id, status: 2 })).toBe(false);
    expect(confirmsRedemptionDecision(id, 'approve', { requestId: other, status: 2 })).toBe(false);
  });

  it('requires issue responses to identify the requested voucher', () => {
    expect(matchesRedemptionRequest(id, { requestId: id.toUpperCase(), status: 3 })).toBe(true);
    expect(matchesRedemptionRequest(id, { requestId: other, status: 3 })).toBe(false);
  });
});
