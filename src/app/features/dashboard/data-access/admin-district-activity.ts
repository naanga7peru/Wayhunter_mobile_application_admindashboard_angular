import { adminRecord, isCount } from '../../../core/http/admin-catalog-read';

// ISO 3166-2:LK identifiers and DCS 2024 display names, lk-iso-dcs-2024-v1.
const districtNames = new Map([
  ['LK-11', 'Colombo'],
  ['LK-12', 'Gampaha'],
  ['LK-13', 'Kalutara'],
  ['LK-21', 'Kandy'],
  ['LK-22', 'Matale'],
  ['LK-23', 'Nuwara Eliya'],
  ['LK-31', 'Galle'],
  ['LK-32', 'Matara'],
  ['LK-33', 'Hambantota'],
  ['LK-41', 'Jaffna'],
  ['LK-42', 'Kilinochchi'],
  ['LK-43', 'Mannar'],
  ['LK-44', 'Vavuniya'],
  ['LK-45', 'Mullaitivu'],
  ['LK-51', 'Batticaloa'],
  ['LK-52', 'Ampara'],
  ['LK-53', 'Trincomalee'],
  ['LK-61', 'Kurunegala'],
  ['LK-62', 'Puttalam'],
  ['LK-71', 'Anuradhapura'],
  ['LK-72', 'Polonnaruwa'],
  ['LK-81', 'Badulla'],
  ['LK-82', 'Moneragala'],
  ['LK-91', 'Ratnapura'],
  ['LK-92', 'Kegalle'],
]);

const periodLength = 30 * 86_400_000;
const epoch = Date.UTC(2026, 0, 1);

export function decodeDistrictActivity(value: unknown) {
  const record = adminRecord(value);
  const { periodId, districts } = record;
  if (Object.keys(record).length !== 2 || typeof periodId !== 'string' ||
      !/^utc30-\d{4}-\d{2}-\d{2}$/.test(periodId) || !Array.isArray(districts) ||
      districts.length > districtNames.size) {
    throw new TypeError('Invalid district report.');
  }
  const start = Date.parse(periodId.slice(6));
  const closedPeriod = epoch + (Math.floor((Date.now() - epoch) / periodLength) - 1) * periodLength;
  if (!Number.isFinite(start) || start < epoch || start !== closedPeriod ||
      new Date(start).toISOString().slice(0, 10) !== periodId.slice(6)) {
    throw new TypeError('Invalid district reporting period.');
  }

  const seen = new Set<string>();
  const rows = districts.map(value => {
    const row = adminRecord(value);
    const { districtCode, districtName, tripCount } = row;
    if (Object.keys(row).length !== 3 || typeof districtCode !== 'string' ||
        typeof districtName !== 'string' || districtNames.get(districtCode) !== districtName ||
        !isCount(tripCount) || tripCount < 5 || seen.has(districtCode)) {
      throw new TypeError('Invalid published district cell.');
    }
    seen.add(districtCode);
    return { districtCode, districtName, tripCount };
  });
  return { periodId, rows, scale: Math.max(1, ...rows.map(row => row.tripCount)) };
}
