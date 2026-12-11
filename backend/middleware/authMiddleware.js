import crypto from 'crypto';
import User from '../models/User.js';
import { AppError } from '../services/authService.js';
import { verifyAccessToken } from '../utils/tokenUtils.js';

/**
 * Authenticate requests using the HttpOnly accessToken cookie.
 */
export async function protect(req, res, next) {
  try {
    const token = req.cookies?.accessToken;
    if (!token) {
      return next(new AppError(401, 'Authentication required'));
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      return next(new AppError(401, 'Invalid or expired access token'));
    }

    const user = await User.findById(decoded.sub).select('-passwordHash -refreshTokenHash');
    if (!user) {
      return next(new AppError(401, 'User no longer exists'));
    }

    if (decoded.tokenVersion !== user.tokenVersion) {
      return next(new AppError(401, 'Session has been revoked'));
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Double-submit cookie CSRF protection for cookie-authenticated state-changing requests.
 */
export function verifyCsrf(req, res, next) {
  const csrfCookie = req.cookies?.csrfToken;
  const csrfHeader = req.headers['x-csrf-token'];

  if (
    typeof csrfCookie !== 'string' ||
    typeof csrfHeader !== 'string' ||
    !csrfCookie ||
    !csrfHeader
  ) {
    return next(new AppError(403, 'CSRF token missing'));
  }

  const bufCookie = Buffer.from(csrfCookie);
  const bufHeader = Buffer.from(csrfHeader);

  if (bufCookie.length !== bufHeader.length || !crypto.timingSafeEqual(bufCookie, bufHeader)) {
    return next(new AppError(403, 'Invalid CSRF token'));
  }

  next();
}

/**
 * Validate request body against a Zod schema.
 */
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new AppError(400, 'Validation failed', errors));
    }
    req.body = result.data;
    next();
  };
}

/**
 * Centralized error-handling middleware.
 */
export function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const message =
    err.isOperational || process.env.NODE_ENV !== 'production'
      ? err.message
      : 'Internal server error';

  const response = {
    success: false,
    message,
  };

  if (err.errors) {
    response.errors = err.errors;
  }

  if (process.env.NODE_ENV === 'development' && !err.isOperational) {
    console.error(err);
  }

  res.status(statusCode).json(response);
}
