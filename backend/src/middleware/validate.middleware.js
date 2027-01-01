import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req.body, req.query, and/or req.params against Zod schemas.
 * Expects an object: { body?: ZodSchema, query?: ZodSchema, params?: ZodSchema }
 */
export const validateRequest = (schemas = {}) => (req, _res, next) => {
  try {
    const validationErrors = [];

    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          validationErrors.push({
            location: part,
            field: issue.path.join('.') || part,
            message: issue.message,
          });
        }
      } else if (part === 'query') {
        // Mutate in place for compatibility across Express versions
        for (const key of Object.keys(req.query)) {
          delete req.query[key];
        }
        Object.assign(req.query, result.data);
      } else {
        req[part] = result.data;
      }
    }

    if (validationErrors.length > 0) {
      return next(
        ApiError.badRequest('Validation failed', validationErrors, 'VALIDATION_ERROR')
      );
    }

    return next();
  } catch (err) {
    return next(err);
  }
};
