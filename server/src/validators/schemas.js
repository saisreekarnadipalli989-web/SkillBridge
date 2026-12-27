import { z } from 'zod';
import { isValidTimeZone } from '../utils/time.js';

export const LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'];
export const SESSION_STATUSES = ['REQUESTED', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'COMPLETED'];

const positiveIntId = z.coerce.number().int().positive();

const isoDateString = z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
  message: 'Must be a valid ISO-8601 timestamp.',
});

const safeUrlOrNull = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => val === '' || val.startsWith('https://') || val.startsWith('http://'),
    'Avatar URL must start with https:// or http://.'
  )
  .nullable()
  .optional();

export const idParamSchema = z.object({
  id: positiveIntId,
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  email: z.string().trim().toLowerCase().email('Please provide a valid email address.').max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password must be at most 128 characters.'),
  timezone: z
    .string()
    .trim()
    .default('UTC')
    .refine(isValidTimeZone, 'Must be a valid IANA timezone (e.g. UTC, Asia/Kolkata).'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email address.').max(255),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    headline: z.string().trim().max(140).nullable().optional(),
    bio: z.string().trim().max(2000).nullable().optional(),
    timezone: z
      .string()
      .trim()
      .refine(isValidTimeZone, 'Must be a valid IANA timezone.')
      .optional(),
    avatarUrl: safeUrlOrNull,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one profile field to update.',
  });

export const teachingSkillsSchema = z.object({
  skills: z
    .array(
      z.object({
        skillId: positiveIntId,
        proficiencyLevel: z.enum(LEVELS),
        notes: z.string().trim().max(255).nullable().optional(),
      })
    )
    .max(30),
});

export const learningSkillsSchema = z.object({
  skills: z
    .array(
      z.object({
        skillId: positiveIntId,
        targetLevel: z.enum(LEVELS),
        notes: z.string().trim().max(255).nullable().optional(),
      })
    )
    .max(30),
});

export const availabilityCreateSchema = z
  .object({
    startTime: isoDateString,
    endTime: isoDateString,
    label: z.string().trim().max(100).nullable().optional(),
  })
  .refine((d) => new Date(d.endTime).getTime() > new Date(d.startTime).getTime(), {
    message: 'End time must be after start time.',
    path: ['endTime'],
  });

export const availabilityUpdateSchema = z
  .object({
    startTime: isoDateString.optional(),
    endTime: isoDateString.optional(),
    label: z.string().trim().max(100).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const createSessionSchema = z
  .object({
    teacherId: positiveIntId,
    learnerId: positiveIntId,
    skillId: positiveIntId,
    startTime: isoDateString,
    endTime: isoDateString,
    credits: z.coerce.number().int().min(10, 'Credits must be at least 10.').max(240, 'Credits cannot exceed 240.'),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((d) => new Date(d.endTime).getTime() > new Date(d.startTime).getTime(), {
    message: 'End time must be after start time.',
    path: ['endTime'],
  })
  .refine((d) => d.teacherId !== d.learnerId, {
    message: 'Teacher and learner must be different users.',
    path: ['learnerId'],
  });

export const cancelSessionSchema = z.object({
  reason: z.string().trim().max(255).nullable().optional(),
});

export const listSessionsQuerySchema = z.object({
  status: z.enum(SESSION_STATUSES).optional(),
  role: z.enum(['teacher', 'learner']).optional(),
});

export const createReviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5.').max(5, 'Rating must be between 1 and 5.'),
  comment: z.string().trim().max(1000).nullable().optional(),
});

export const createConversationSchema = z.object({
  otherUserId: positiveIntId,
});

export const createMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty.').max(2000, 'Message is too long (max 2000 chars).'),
});

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
