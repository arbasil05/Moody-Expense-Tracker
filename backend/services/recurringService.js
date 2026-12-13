import { randomUUID } from 'node:crypto';
import RecurringRule from '../models/RecurringRule.js';
import Transaction from '../models/Transaction.js';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const MAX_CATCH_UP = 24;

export function resolveTodayLocal(value, now = new Date()) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T00:00:00Z`);
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value &&
        value <= new Date(now.getTime() + DAY_MS).toISOString().slice(0, 10)) return value;
  }
  return now.toISOString().slice(0, 10);
}

export function nextMonthlyDueDate(dueDate, anchorDay) {
  const month = new Date(`${dueDate}T00:00:00Z`);
  month.setUTCDate(1);
  month.setUTCMonth(month.getUTCMonth() + 1);
  return dueInMonth(month, anchorDay);
}

function dueInMonth(month, anchorDay) {
  const end = new Date(month);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  month.setUTCDate(Math.min(anchorDay, end.getUTCDate()));
  return month.toISOString().slice(0, 10);
}

export function firstMonthlyDueDate(today, anchorDay) {
  const month = new Date(`${today}T00:00:00Z`);
  month.setUTCDate(1);
  const dueDate = dueInMonth(month, anchorDay);
  return dueDate >= today ? dueDate : nextMonthlyDueDate(today, anchorDay);
}

export async function attachRecurringRule(transaction, { tzOffsetMinutes = 0, timeOfDay }, session) {
  const local = new Date(transaction.date.getTime() + tzOffsetMinutes * MINUTE_MS).toISOString();
  const dueDate = local.slice(0, 10);
  const anchorDay = Number(dueDate.slice(8));
  const [rule] = await RecurringRule.create([{
    userId: transaction.userId,
    type: transaction.type,
    amount: transaction.amount,
    categoryId: transaction.categoryId,
    paymentMethod: transaction.paymentMethod,
    note: transaction.description,
    anchorDay,
    timeOfDay: timeOfDay ?? local.slice(11, 16),
    tzOffsetMinutes,
    nextDueDate: nextMonthlyDueDate(dueDate, anchorDay),
    sourceTransactionId: transaction._id,
  }], { session });
  transaction.recurringRuleId = rule._id;
  transaction.dueDate = dueDate;
  await transaction.save({ session });
  return rule;
}

export async function ensureRecurringUpToDate(userId, todayLocal) {
  const rules = await RecurringRule.find({ userId, active: true, nextDueDate: { $lte: todayLocal } }).lean();
  let created = 0;
  for (const rule of rules) {
    let dueDate = rule.nextDueDate;
    for (let count = 0; count < MAX_CATCH_UP && dueDate <= todayLocal; count += 1) {
      const date = new Date(Date.parse(`${dueDate}T${rule.timeOfDay}:00Z`) -
        rule.tzOffsetMinutes * MINUTE_MS);
      try {
        await Transaction.create({
          userId,
          type: rule.type,
          amount: rule.amount,
          categoryId: rule.categoryId,
          paymentMethod: rule.paymentMethod,
          description: rule.note,
          date,
          clientId: randomUUID(),
          recurringRuleId: rule._id,
          dueDate,
        });
        created += 1;
      } catch (error) {
        if (error.code !== 11000 || !error.keyPattern?.recurringRuleId || !error.keyPattern?.dueDate) throw error;
      }
      dueDate = nextMonthlyDueDate(dueDate, rule.anchorDay);
    }
    await RecurringRule.updateOne({ _id: rule._id, userId, active: true }, { $max: { nextDueDate: dueDate } });
  }
  return created;
}
