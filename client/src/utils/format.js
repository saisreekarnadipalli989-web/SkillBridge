export function formatDateTime(isoString, timeZone = 'UTC') {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    }).format(date);
  } catch {
    return date.toUTCString();
  }
}

export function toLocalInputValue(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function statusPillClass(status) {
  switch (status) {
    case 'COMPLETED':
      return 'sb-pill sb-pill-success';
    case 'ACCEPTED':
      return 'sb-pill sb-pill-teal';
    case 'REQUESTED':
      return 'sb-pill sb-pill-amber';
    case 'REJECTED':
    case 'CANCELLED':
      return 'sb-pill sb-pill-danger';
    default:
      return 'sb-pill sb-pill-navy';
  }
}

export const LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'];

export const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Madrid',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Australia/Sydney',
];
