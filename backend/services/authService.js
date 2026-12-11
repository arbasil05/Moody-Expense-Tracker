import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { seedDefaultCategories } from './categoryService.js';
import {
  hashToken,
  parseDurationToMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/tokenUtils.js';

export class AppError extends Error {
  constructor(statusCode, message, errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.errors = errors;
  }
}

function sanitizeUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    openingBalance: user.openingBalance ?? 0,
    onboarded: user.onboarded ?? false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function constantTimeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

async function issueTokensForUser(user) {
  const payload = {
    sub: user._id.toString(),
    tokenVersion: user.tokenVersion,
  };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  const refreshExpiresMs = parseDurationToMs(process.env.JWT_REFRESH_EXPIRES_IN);
  user.refreshTokenHash = hashToken(refreshToken);
  user.refreshTokenExpiresAt = new Date(Date.now() + refreshExpiresMs);
  await user.save();

  return { accessToken, refreshToken };
}

/**
 * Bootstrap the single user account if no user exists.
 */
export async function bootstrapUser({ name, email, password, bootstrapSecret }) {
  const expectedSecret = process.env.BOOTSTRAP_SECRET;
  if (!constantTimeCompare(bootstrapSecret, expectedSecret)) {
    throw new AppError(403, 'Invalid bootstrap secret');
  }

  const existingCount = await User.countDocuments();
  if (existingCount > 0) {
    throw new AppError(409, 'Account has already been initialized');
  }

  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS);
  const passwordHash = await bcrypt.hash(password, saltRounds);

  const user = await User.create({
    name,
    email: email.toLowerCase().trim(),
    passwordHash,
  });

  await seedDefaultCategories(user._id);

  const { accessToken, refreshToken } = await issueTokensForUser(user);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
}

/**
 * Authenticate the user with email and password.
 * Uses generic error messages to prevent account enumeration.
 */
export async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw new AppError(401, 'Invalid email or password');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'Invalid email or password');
  }

  const { accessToken, refreshToken } = await issueTokensForUser(user);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
}

/**
 * Validate and rotate refresh token.
 * Detects refresh token reuse and revokes the session if detected.
 */
export async function refreshUserTokens(refreshToken) {
  if (!refreshToken) {
    throw new AppError(401, 'Refresh token is required');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError(401, 'Invalid or expired refresh token');
  }

  if (decoded.tokenVersion !== user.tokenVersion) {
    throw new AppError(401, 'Session has been revoked');
  }

  if (!user.refreshTokenHash || !user.refreshTokenExpiresAt) {
    throw new AppError(401, 'Refresh token has been revoked');
  }

  if (user.refreshTokenExpiresAt < new Date()) {
    user.refreshTokenHash = null;
    user.refreshTokenExpiresAt = null;
    await user.save();
    throw new AppError(401, 'Refresh token has expired');
  }

  const incomingHash = hashToken(refreshToken);
  if (!constantTimeCompare(incomingHash, user.refreshTokenHash)) {
    // Reuse detected: revoke all active credentials for this user
    user.refreshTokenHash = null;
    user.refreshTokenExpiresAt = null;
    user.tokenVersion += 1;
    await user.save();
    throw new AppError(401, 'Refresh token reuse detected. Please log in again.');
  }

  const { accessToken, refreshToken: newRefreshToken } = await issueTokensForUser(user);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken: newRefreshToken,
  };
}

/**
 * Revoke the user's refresh token and invalidate current access tokens.
 */
export async function logoutUser(refreshToken) {
  if (!refreshToken) {
    return;
  }

  try {
    const decoded = verifyRefreshToken(refreshToken);
    const user = await User.findById(decoded.sub);
    if (user) {
      user.refreshTokenHash = null;
      user.refreshTokenExpiresAt = null;
      user.tokenVersion += 1;
      await user.save();
    }
  } catch {
    // Token is already invalid or expired; cookies will still be cleared.
  }
}

/**
 * Retrieve the currently authenticated user's profile.
 */
export async function getAuthenticatedUser(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'User not found');
  }
  return sanitizeUser(user);
}

export async function saveOpeningBalance(userId, openingBalance) {
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { openingBalance, onboarded: true } },
    { new: true, runValidators: true },
  );
  if (!user) throw new AppError(404, 'User not found');
  return sanitizeUser(user);
}

/**
 * Change the authenticated user's password and revoke all existing tokens.
 */
export async function changeUserPassword({ userId, currentPassword, newPassword }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'User not found');
  }

  const isCurrentValid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isCurrentValid) {
    throw new AppError(401, 'Current password is incorrect');
  }

  if (currentPassword === newPassword) {
    throw new AppError(400, 'New password must be different from the current password');
  }

  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS);
  user.passwordHash = await bcrypt.hash(newPassword, saltRounds);
  user.refreshTokenHash = null;
  user.refreshTokenExpiresAt = null;
  user.tokenVersion += 1;
  await user.save();
}
