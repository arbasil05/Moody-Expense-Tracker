import { Router } from 'express';
import { z } from 'zod';
import {
  archive,
  create,
  getById,
  list,
  remove,
  update,
} from '../controllers/categoryController.js';
import { protect, validate, verifyCsrf } from '../middleware/authMiddleware.js';

const router = Router();

const hexColorRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(50),
  type: z.enum(['income', 'expense']),
  icon: z.string().trim().min(1, 'Icon is required').max(50),
  color: z.string().trim().regex(hexColorRegex, 'Color must be a valid HEX color'),
});

const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').max(50).optional(),
    icon: z.string().trim().min(1, 'Icon cannot be empty').max(50).optional(),
    color: z.string().trim().regex(hexColorRegex, 'Color must be a valid HEX color').optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const archiveCategorySchema = z
  .object({
    isArchived: z.boolean().optional(),
  })
  .optional()
  .default({});

router.use(protect);

router.get('/', list);
router.post('/', verifyCsrf, validate(createCategorySchema), create);
router.get('/:id', getById);
router.patch('/:id', verifyCsrf, validate(updateCategorySchema), update);
router.delete('/:id', verifyCsrf, remove);
router.patch('/:id/archive', verifyCsrf, validate(archiveCategorySchema), archive);

export default router;
