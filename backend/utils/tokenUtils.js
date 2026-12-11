import crypto from 'crypto';
import jwt from 'jsonwebtoken';

/**
 * Convert duration strings like "15m", "7d", "1h", "30s" to milliseconds.
 * Falls back to numeric seconds if a plain number string is provided.
 */
export function parseDurationToMs(duration) {
  if (typeof duration === 'number') {
    return duration * 1000;
  }

  const match = String(duration).trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    const asNumber = Number(duration);
    if (!Number.isNaN(asNumber) && asNumber > 0) {
      return asNumber * 1000;
    }
    throw new Error(`Invalid duration format: "${duration}"`);
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return value * multipliers[unit];
}

/**
 * Sign a short-lived access token.
 */
export function signAccessToken(payload) {
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET, {
    expiresIn: process.env.JWT_ACCESS_EXPIRES_IN,
  });
}

/**
 * Sign a long-lived refresh token.
 */
export function signRefreshToken(payload) {
  return jwt.sign({ ...payload, jti: crypto.randomUUID() }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN,
  });
}

/**
 * Verify an access token and return its decoded payload.
 */
export function verifyAccessToken(token) {
  return jwt.verify(token, process.env.JWT_ACCESS_SECRET);
}

/**
 * Verify a refresh token and return its decoded payload.
 */
export function verifyRefreshToken(token) {
  return jwt.verify(token, process.env.JWT_REFRESH_SECRET);
}

/**
 * Create a deterministic SHA-256 hex digest of a token for secure DB storage.
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Build cookie options from environment configuration.
 */
export function getCookieOptions(maxAgeMs) {
  const isSecure = process.env.COOKIE_SECURE === 'true';
  const sameSite = process.env.COOKIE_SAME_SITE || 'lax';
  const domain = process.env.COOKIE_DOMAIN?.trim();

  const options = {
    httpOnly: true,
    secure: isSecure,
    sameSite,
    path: '/',
  };

  if (domain) {
    options.domain = domain;
  }

  if (typeof maxAgeMs === 'number') {
    options.maxAge = maxAgeMs;
  }

  return options;
}

/**
 * Generate a cryptographically random CSRF token.
 */
export function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}
