import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { parseUtcDate, toIsoUtc, toMySqlUtc } from '../utils/time.js';
import {
  createAvailability,
  deleteAvailability,
  findAvailabilityById,
  findOverlappingAvailability,
  listUserAvailability,
  updateAvailability,
} from '../repositories/availabilityRepository.js';

function mapWindow(w) {
  return {
    id: w.id,
    userId: w.user_id,
    startTime: toIsoUtc(w.start_time),
    endTime: toIsoUtc(w.end_time),
    label: w.label,
    createdAt: w.created_at,
    updatedAt: w.updated_at,
  };
}

export async function getMyAvailability(userId) {
  const rows = await listUserAvailability(userId);
  return rows.map(mapWindow);
}

export async function addAvailability(userId, { startTime, endTime, label }) {
  const start = parseUtcDate(startTime, 'startTime');
  const end = parseUtcDate(endTime, 'endTime');
  if (end.getTime() <= start.getTime()) {
    throw badRequest('End time must be after start time.', 'INVALID_TIME_RANGE');
  }

  const startSql = toMySqlUtc(start);
  const endSql = toMySqlUtc(end);

  const overlaps = await findOverlappingAvailability(userId, startSql, endSql);
  if (overlaps.length > 0) {
    throw conflict(
      'This availability window overlaps an existing window on your calendar.',
      'AVAILABILITY_OVERLAP'
    );
  }

  const created = await createAvailability({ userId, startTime: startSql, endTime: endSql, label });
  return mapWindow(created);
}

export async function editAvailability(userId, id, fields) {
  const existing = await findAvailabilityById(id);
  if (!existing) throw notFound('Availability window not found.');
  if (existing.user_id !== userId) {
    throw forbidden('You can only modify your own availability windows.');
  }

  const start = fields.startTime ? parseUtcDate(fields.startTime, 'startTime') : new Date(toIsoUtc(existing.start_time));
  const end = fields.endTime ? parseUtcDate(fields.endTime, 'endTime') : new Date(toIsoUtc(existing.end_time));
  if (end.getTime() <= start.getTime()) {
    throw badRequest('End time must be after start time.', 'INVALID_TIME_RANGE');
  }

  const startSql = toMySqlUtc(start);
  const endSql = toMySqlUtc(end);

  const overlaps = await findOverlappingAvailability(userId, startSql, endSql, id);
  if (overlaps.length > 0) {
    throw conflict(
      'Updated availability window overlaps another window on your calendar.',
      'AVAILABILITY_OVERLAP'
    );
  }

  const updated = await updateAvailability(id, {
    startTime: startSql,
    endTime: endSql,
    label: fields.label !== undefined ? fields.label : existing.label,
  });
  return mapWindow(updated);
}

export async function removeAvailability(userId, id) {
  const existing = await findAvailabilityById(id);
  if (!existing) throw notFound('Availability window not found.');
  if (existing.user_id !== userId) {
    throw forbidden('You can only delete your own availability windows.');
  }
  await deleteAvailability(id);
  return { deleted: true, id };
}
