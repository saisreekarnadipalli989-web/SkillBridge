import { badRequest } from './errors.js';

/**
 * Formats a JS Date into MySQL UTC DATETIME string: "YYYY-MM-DD HH:MM:SS"
 */
export function toMySqlUtc(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    throw badRequest('Invalid timestamp provided.');
  }
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Converts a MySQL UTC DATETIME (Date object or string) into an ISO-8601 UTC string.
 */
export function toIsoUtc(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const normalized = String(value).includes('T')
    ? String(value)
    : `${String(value).replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Parses an ISO-8601 date string into a valid UTC Date instance.
 */
export function parseUtcDate(value, fieldName = 'timestamp') {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw badRequest(`Invalid ${fieldName}. Provide a valid ISO-8601 timestamp.`);
  }
  return d;
}

/**
 * Half-open interval overlap check: [startA, endA) overlaps [startB, endB)
 * iff startA < endB AND endA > startB.
 * Back-to-back sessions (10:00-11:00 and 11:00-12:00) do NOT overlap.
 */
export function intervalsOverlap(startA, endA, startB, endB) {
  const a0 = new Date(startA).getTime();
  const a1 = new Date(endA).getTime();
  const b0 = new Date(startB).getTime();
  const b1 = new Date(endB).getTime();
  return a0 < b1 && a1 > b0;
}

export function overlapMinutes(startA, endA, startB, endB) {
  const a0 = new Date(startA).getTime();
  const a1 = new Date(endA).getTime();
  const b0 = new Date(startB).getTime();
  const b1 = new Date(endB).getTime();
  const start = Math.max(a0, b0);
  const end = Math.min(a1, b1);
  return end > start ? Math.round((end - start) / 60000) : 0;
}

export function isValidTimeZone(tz) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function normalizePair(userId1, userId2) {
  const a = Number(userId1);
  const b = Number(userId2);
  return a < b ? [a, b] : [b, a];
}
