import { Router } from 'express';
import { z } from 'zod';
import {
  create,
  getById,
  list,
  remove,
  update,
} from '../controllers/transactionController.js';
import { protect, validate, verifyCsrf } from '../middleware/authMiddleware.js';

const router = Router();

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const paymentMethodEnum = z.enum(['cash', 'UPI', 'card', 'bank transfer', 'other']);
const typeEnum = z.enum(['income', 'expense']);

const createTransactionSchema = z.object({
  type: typeEnum,
  amount: z
    .number({ invalid_type_error: 'Amount must be a number' })
    .int('Amount must be an integer in smallest currency unit (paise)')
    .positive('Amount must be a positive integer'),
  categoryId: z.string().regex(objectIdRegex, 'Invalid categoryId'),
  description: z.string().trim().min(1, 'Description is required').max(200),
  date: z.coerce.date({ invalid_type_error: 'Invalid date' }),
  paymentMethod: paymentMethodEnum,
  notes: z.string().trim().max(1000).optional().default(''),
  clientId: z.string().uuid('clientId must be a valid UUID'),
});

const updateTransactionSchema = z
  .object({
    type: typeEnum.optional(),
    amount: z
      .number({ invalid_type_error: 'Amount must be a number' })
      .int('Amount must be an integer in smallest currency unit (paise)')
      .positive('Amount must be a positive integer')
      .optional(),
    categoryId: z.string().regex(objectIdRegex, 'Invalid categoryId').optional(),
    description: z.string().trim().min(1, 'Description cannot be empty').max(200).optional(),
    date: z.coerce.date({ invalid_type_error: 'Invalid date' }).optional(),
    paymentMethod: paymentMethodEnum.optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

router.use(protect);

router.post('/', verifyCsrf, validate(createTransactionSchema), create);
router.get('/', list);
router.get('/:id', getById);
router.patch('/:id', verifyCsrf, validate(updateTransactionSchema), update);
router.delete('/:id', verifyCsrf, remove);

export default router;
