import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { protect, validate, verifyCsrf } from '../middleware/authMiddleware.js';
import RecurringRule from '../models/RecurringRule.js';
import Transaction from '../models/Transaction.js';
import { AppError } from '../services/authService.js';
import { firstMonthlyDueDate, resolveTodayLocal } from '../services/recurringService.js';

const router = Router();
const updateSchema = z.union([
  z.object({ active: z.boolean(), today: z.unknown().optional() }).strict(),
  z.object({ amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict(),
]);

function serializeRule(rule) {
  const { _id, type, amount, categoryId, paymentMethod, note, anchorDay, nextDueDate, active, createdAt } = rule;
  return { id: _id.toString(), type, amount, categoryId, paymentMethod, note, anchorDay, nextDueDate, active, createdAt };
}

router.use(protect);

router.get('/', async (req, res) => {
  const rules = await RecurringRule.find({ userId: req.user._id }).sort({ active: -1, createdAt: -1 }).lean();
  res.json({ success: true, data: { rules: rules.map(serializeRule) } });
});

router.patch('/:id', verifyCsrf, validate(updateSchema), async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new AppError(400, 'Invalid recurring rule ID');
  const filter = { _id: req.params.id, userId: req.user._id };
  const { active, today, amount } = req.body;
  let rule = amount === undefined
    ? await RecurringRule.findOne(filter).lean()
    : await RecurringRule.findOneAndUpdate(filter, { $set: { amount } }, { new: true, runValidators: true }).lean();
  if (!rule) throw new AppError(404, 'Recurring rule not found');

  if (active !== undefined && rule.active !== active) {
    const changes = { active };
    if (active) changes.nextDueDate = firstMonthlyDueDate(resolveTodayLocal(today), rule.anchorDay);
    rule = await RecurringRule.findOneAndUpdate(
      { ...filter, active: !active }, { $set: changes }, { new: true, runValidators: true },
    ).lean() || await RecurringRule.findOne(filter).lean();
  }
  res.json({ success: true, data: { rule: serializeRule(rule) } });
});

router.delete('/:id', verifyCsrf, async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new AppError(400, 'Invalid recurring rule ID');
  const userId = req.user._id;
  await mongoose.connection.transaction(async session => {
    const rule = await RecurringRule.findOneAndDelete({ _id: req.params.id, userId }, { session });
    if (!rule) throw new AppError(404, 'Recurring rule not found');
    // Let the original payment start a new schedule without rewriting past occurrences.
    await Transaction.updateOne(
      { _id: rule.sourceTransactionId, userId, recurringRuleId: rule._id },
      { $unset: { recurringRuleId: 1, dueDate: 1 } },
      { session },
    );
  });
  res.json({ success: true });
});

export default router;
