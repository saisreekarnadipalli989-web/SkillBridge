import { badRequest } from '../utils/errors.js';

/**
 * Validates req.body, req.params, or req.query using a Zod schema.
 * Writes sanitized parsed output back onto req[source].
 */
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(badRequest('Invalid request data.', 'VALIDATION_ERROR', details));
    }
    req[source] = result.data;
    return next();
  };
}
