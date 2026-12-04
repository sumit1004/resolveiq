import { AppError } from '../utils/apiResponse.js';

/**
 * Validates request parts (body, query, params) against Zod schemas.
 * Attaches parsed values back onto req.
 */
export function validateRequest({ body, query, params } = {}) {
  return (req, _res, next) => {
    try {
      if (params) {
        const result = params.safeParse(req.params);
        if (!result.success) {
          throw new AppError('Invalid route parameters', {
            statusCode: 400,
            code: 'VALIDATION_ERROR',
            details: formatZodIssues(result.error.issues)
          });
        }
        req.params = result.data;
      }

      if (query) {
        const result = query.safeParse(req.query);
        if (!result.success) {
          throw new AppError('Invalid query parameters', {
            statusCode: 400,
            code: 'VALIDATION_ERROR',
            details: formatZodIssues(result.error.issues)
          });
        }
        req.query = result.data;
      }

      if (body) {
        const result = body.safeParse(req.body);
        if (!result.success) {
          throw new AppError('Invalid request body', {
            statusCode: 400,
            code: 'VALIDATION_ERROR',
            details: formatZodIssues(result.error.issues)
          });
        }
        req.body = result.data;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

function formatZodIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || 'root',
    message: issue.message
  }));
}
