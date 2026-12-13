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
import { PAYMENT_METHOD_IDS } from '../config/paymentMethods.js';

const router = Router();

const paymentMethodEnum = z.enum(PAYMENT_METHOD_IDS, {
  error: 'Payment method must be upi, card, or cash',
});
const typeEnum = z.enum(['income', 'expense']);
const repeatFields = {
  repeat: z.boolean().optional(),
  tzOffsetMinutes: z.number().int().min(-840).max(840).optional(),
  timeOfDay: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
};

const createTransactionSchema = z.object({
  type: typeEnum,
  amount: z
    .number({ invalid_type_error: 'Amount must be a number' })
    .int('Amount must be an integer in smallest currency unit (paise)')
    .positive('Amount must be a positive integer'),
  categoryId: z.string().trim().min(1, 'Category ID is required'),
  description: z.string().trim().min(1, 'Description is required').max(200),
  date: z.coerce.date({ invalid_type_error: 'Invalid date' }),
  paymentMethod: paymentMethodEnum.optional(),
  notes: z.string().trim().max(1000).optional().default(''),
  clientId: z.string().uuid('clientId must be a valid UUID'),
  ...repeatFields,
});

const updateTransactionSchema = z
  .object({
    type: typeEnum.optional(),
    amount: z
      .number({ invalid_type_error: 'Amount must be a number' })
      .int('Amount must be an integer in smallest currency unit (paise)')
      .positive('Amount must be a positive integer')
      .optional(),
    categoryId: z.string().trim().min(1, 'Category ID is required').optional(),
    description: z.string().trim().min(1, 'Description cannot be empty').max(100).optional(),
    paymentMethod: paymentMethodEnum.optional(),
    notes: z.string().trim().max(100).optional(),
    ...repeatFields,
  })
  .strict()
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
