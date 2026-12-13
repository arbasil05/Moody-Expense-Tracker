import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import {
  bootstrap,
  changePassword,
  login,
  logout,
  me,
  refresh,
  onboarding,
} from '../controllers/authController.js';
import { protect, validate, verifyCsrf } from '../middleware/authMiddleware.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

const bootstrapLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many bootstrap attempts. Please try again later.',
  },
});

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

const bootstrapSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: passwordSchema,
  bootstrapSecret: z.string().min(1, 'Bootstrap secret is required'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

router.post('/bootstrap', bootstrapLimiter, validate(bootstrapSchema), bootstrap);
router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/refresh', verifyCsrf, refresh);
router.post('/logout', verifyCsrf, logout);
router.get('/me', protect, me, (err, req, res, next) => {
  // After a reload the client needs the CSRF value even if the access cookie expired.
  if (err.statusCode !== 401 || !req.cookies?.refreshToken || !req.cookies.csrfToken) return next(err);
  res.set('Cache-Control', 'no-store');
  res.status(401).json({
    success: false,
    message: err.message,
    data: { csrfToken: req.cookies.csrfToken },
  });
});
router.post(
  '/onboarding',
  protect,
  verifyCsrf,
  validate(z.object({
    openingBalance: z.number().min(0).max(10000000).refine(
      (value) => /^\d+(\.\d{1,2})?$/.test(String(value)),
      'Opening balance must have at most two decimal places',
    ),
  })),
  onboarding,
);
router.patch(
  '/change-password',
  protect,
  verifyCsrf,
  validate(changePasswordSchema),
  changePassword
);

export default router;
