import { Router } from 'express';
import { z } from 'zod';
import {
  getAll,
  getSection,
  reset,
  updateGeneral,
  updateSection,
} from '../controllers/settingsController.js';
import { protect, validate, verifyCsrf } from '../middleware/authMiddleware.js';

const router = Router();
const hexRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

const generalSchema = z
  .object({
    currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD']).optional(),
    dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).optional(),
    reportingTimezone: z.string().trim().min(1).max(60).optional(),
    weekStartDay: z.enum(['sunday', 'monday', 'saturday']).optional(),
    numberFormat: z.enum(['en-IN', 'en-US', 'en-GB']).optional(),
  })
  .strict();

const themeSchema = z
  .object({
    mode: z.enum(['light', 'dark', 'system']).optional(),
    accentColor: z.string().regex(hexRegex, 'Invalid HEX color').optional(),
    customPalette: z
      .object({
        primary: z.string().regex(hexRegex).optional(),
        secondary: z.string().regex(hexRegex).optional(),
        surface: z.string().regex(hexRegex).optional(),
        muted: z.string().regex(hexRegex).optional(),
      })
      .strict()
      .optional(),
    cardAppearance: z.enum(['flat', 'elevated', 'bordered', 'glass']).optional(),
    borderRadius: z.enum(['none', 'sm', 'md', 'lg', 'xl', 'full']).optional(),
  })
  .strict();

const backgroundSchema = z
  .object({
    type: z.enum(['solid', 'gradient', 'animated']).optional(),
    identifier: z.string().trim().min(1).max(60).optional(),
    enabled: z.boolean().optional(),
    primaryColor: z.string().regex(hexRegex, 'Invalid HEX color').optional(),
    secondaryColor: z.string().regex(hexRegex, 'Invalid HEX color').optional(),
    intensity: z.number().min(0).max(100).optional(),
    blur: z.number().min(0).max(100).optional(),
    overlayOpacity: z.number().min(0).max(1).optional(),
    options: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  })
  .strict();

const typographySchema = z
  .object({
    fontFamily: z
      .enum(['Inter', 'Roboto', 'Poppins', 'Plus Jakarta Sans', 'JetBrains Mono', 'System'])
      .optional(),
    fontSize: z.enum(['sm', 'md', 'lg']).optional(),
    fontWeight: z.enum(['normal', 'medium', 'semibold']).optional(),
    lineHeight: z.enum(['compact', 'normal', 'relaxed']).optional(),
  })
  .strict();

const layoutSchema = z
  .object({
    density: z.enum(['compact', 'comfortable', 'spacious']).optional(),
    sidebarCollapsed: z.boolean().optional(),
    widgets: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(50),
            visible: z.boolean(),
            order: z.number().int().min(0),
            config: z.record(z.string(), z.unknown()).optional().default({}),
          })
          .strict()
      )
      .optional(),
  })
  .strict();

const resetSchema = z
  .object({
    section: z.enum(['general', 'theme', 'background', 'typography', 'layout']).optional(),
  })
  .strict()
  .optional()
  .default({});

router.use(protect);

router.get('/', getAll);
router.patch('/', verifyCsrf, validate(generalSchema), updateGeneral);

router.get('/theme', getSection('theme'));
router.put('/theme', verifyCsrf, validate(themeSchema), updateSection('theme'));

router.get('/background', getSection('background'));
router.put('/background', verifyCsrf, validate(backgroundSchema), updateSection('background'));

router.get('/typography', getSection('typography'));
router.put('/typography', verifyCsrf, validate(typographySchema), updateSection('typography'));

router.get('/layout', getSection('layout'));
router.put('/layout', verifyCsrf, validate(layoutSchema), updateSection('layout'));

router.post('/reset', verifyCsrf, validate(resetSchema), reset);

export default router;
