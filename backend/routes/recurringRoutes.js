import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { protect, validate, verifyCsrf } from '../middleware/authMiddleware.js';
import RecurringRule from '../models/RecurringRule.js';
import { AppError } from '../services/authService.js';
import { firstMonthlyDueDate, resolveTodayLocal } from '../services/recurringService.js';

const router = Router();
const activeSchema = z.object({ active: z.boolean(), today: z.unknown().optional() }).strict();

function serializeRule(rule) {
  const { _id, type, amount, categoryId, paymentMethod, note, anchorDay, nextDueDate, active, createdAt } = rule;
  return { id: _id.toString(), type, amount, categoryId, paymentMethod, note, anchorDay, nextDueDate, active, createdAt };
}

router.use(protect);

router.get('/', async (req, res) => {
  const rules = await RecurringRule.find({ userId: req.user._id }).sort({ active: -1, createdAt: -1 }).lean();
  res.json({ success: true, data: { rules: rules.map(serializeRule) } });
});

router.patch('/:id', verifyCsrf, validate(activeSchema), async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new AppError(400, 'Invalid recurring rule ID');
  const filter = { _id: req.params.id, userId: req.user._id };
  const { active, today } = req.body;
  let rule = await RecurringRule.findOne(filter).lean();
  if (!rule) throw new AppError(404, 'Recurring rule not found');

  if (rule.active !== active) {
    const changes = { active };
    if (active) changes.nextDueDate = firstMonthlyDueDate(resolveTodayLocal(today), rule.anchorDay);
    rule = await RecurringRule.findOneAndUpdate(
      { ...filter, active: !active }, { $set: changes }, { new: true, runValidators: true },
    ).lean() || await RecurringRule.findOne(filter).lean();
  }
  res.json({ success: true, data: { rule: serializeRule(rule) } });
});

export default router;
