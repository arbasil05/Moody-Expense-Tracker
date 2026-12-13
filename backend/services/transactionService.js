import mongoose from 'mongoose';
import Transaction from '../models/Transaction.js';
import RecurringRule from '../models/RecurringRule.js';
import { CATEGORY_BY_ID } from '../config/categories.js';
import { getPaymentMethod } from '../config/paymentMethods.js';
import { AppError } from './authService.js';
import { attachRecurringRule, nextMonthlyDueDate } from './recurringService.js';

function assertValidObjectId(id, label = 'Transaction ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}`);
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeTransaction(doc, rule) {
  return {
    id: doc._id.toString(),
    type: doc.type,
    amount: doc.amount,
    categoryId: doc.categoryId.toString(),
    description: doc.description,
    date: doc.date,
    paymentMethod: getPaymentMethod(doc.paymentMethod)?.id ?? null,
    notes: doc.notes,
    clientId: doc.clientId,
    isInitial: doc.isInitial === true,
    recurringRuleId: doc.recurringRuleId?.toString(),
    dueDate: doc.dueDate,
    isRecurring: Boolean(rule?.active),
    canEditRepeat: !doc.isInitial && (!doc.recurringRuleId || rule?.sourceTransactionId.equals(doc._id) === true),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function serializeTransactions(userId, transactions) {
  const ids = transactions.flatMap((transaction) => transaction.recurringRuleId ? [transaction.recurringRuleId] : []);
  const rules = ids.length
    ? await RecurringRule.find({ userId, _id: { $in: ids } }).select('active sourceTransactionId').lean()
    : [];
  const byId = new Map(rules.map((rule) => [rule._id.toString(), rule]));
  return transactions.map((doc) => sanitizeTransaction(doc, byId.get(doc.recurringRuleId?.toString())));
}

function assertValidCategoryForTransaction(categoryId, transactionType, isInitial = false) {
  const category = CATEGORY_BY_ID.get(categoryId);
  if (!category) {
    throw new AppError(400, `Unknown category "${categoryId}"`);
  }
  if (category.id === 'opening_balance') {
    if (isInitial && transactionType === 'income') return category;
    throw new AppError(400, 'Opening balance is reserved for initial income transactions');
  }
  if (isInitial || category.type !== transactionType) {
    throw new AppError(
      400,
      `Category "${category.label}" is not valid for ${transactionType} transactions`,
    );
  }
  return category;
}

/**
 * Create a new transaction for the authenticated user.
 * Prevents duplicate transactions using clientId.
 */
export async function createTransaction(userId, { repeat, tzOffsetMinutes, timeOfDay, ...data }) {
  assertValidCategoryForTransaction(data.categoryId, data.type, data.isInitial === true);

  const existing = await Transaction.findOne({ userId, clientId: data.clientId });
  if (existing) {
    throw new AppError(409, 'Transaction with this clientId already exists');
  }

  const fields = { ...data, userId };
  if (!repeat) return sanitizeTransaction(await Transaction.create(fields));
  if (data.isInitial) throw new AppError(400, 'Opening balances cannot repeat');
  return mongoose.connection.transaction(async (session) => {
    const transaction = new Transaction(fields);
    const rule = await attachRecurringRule(transaction, { tzOffsetMinutes, timeOfDay }, session);
    return sanitizeTransaction(transaction, rule);
  });
}

/**
 * Get paginated, filtered, searched, and sorted transactions for the authenticated user.
 */
export async function getTransactions(userId, query) {
  const {
    page = 1,
    limit = 20,
    type,
    categoryId,
    paymentMethod,
    startDate,
    endDate,
    search,
    isInitial,
    sortBy = 'date',
    sortOrder = 'desc',
  } = query;

  const filter = { userId, deletedAt: null };

  if (type) {
    filter.type = type;
  }

  if (categoryId) {
    const category = CATEGORY_BY_ID.get(categoryId);
    if (!category) throw new AppError(400, `Unknown category "${categoryId}"`);
    if (type && category.type !== 'system' && category.type !== type) {
      throw new AppError(400, `Category "${category.label}" is not valid for ${type} transactions`);
    }
    filter.categoryId = categoryId;
  }

  if (paymentMethod) {
    filter.paymentMethod = paymentMethod;
  }

  if (isInitial === 'true' || isInitial === true) {
    filter.isInitial = true;
  }

  if (startDate || endDate) {
    filter.date = {};
    if (startDate) {
      filter.date.$gte = new Date(startDate);
    }
    if (endDate) {
      filter.date.$lte = new Date(endDate);
    }
  }

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ description: regex }, { notes: regex }];
  }

  const allowedSortFields = ['date', 'amount', 'createdAt'];
  const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'date';
  const sortDirection = sortOrder === 'asc' ? 1 : -1;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [docs, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ [sortField]: sortDirection, _id: -1 })
      .skip(skip)
      .limit(limitNum),
    Transaction.countDocuments(filter),
  ]);

  return {
    transactions: await serializeTransactions(userId, docs),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
}

/**
 * Get a single non-deleted transaction by ID for the authenticated user.
 */
export async function getTransactionById(userId, id) {
  assertValidObjectId(id);

  const transaction = await Transaction.findOne({ _id: id, userId, deletedAt: null });
  if (!transaction) {
    throw new AppError(404, 'Transaction not found');
  }

  const [result] = await serializeTransactions(userId, [transaction]);
  return result;
}

/**
 * Update a non-deleted transaction by ID for the authenticated user.
 */
export async function updateTransaction(userId, id, { repeat, tzOffsetMinutes, timeOfDay, ...data }) {
  assertValidObjectId(id);

  if (data.type !== undefined && !['income', 'expense'].includes(data.type)) {
    throw new AppError(400, 'Type must be either income or expense');
  }
  if (data.amount !== undefined &&
    (!Number.isSafeInteger(data.amount) || data.amount <= 0)) {
    throw new AppError(400, 'Amount must be a positive integer in paise');
  }
  if (data.description !== undefined &&
    (typeof data.description !== 'string' || !data.description.trim() || data.description.length > 100)) {
    throw new AppError(400, 'Description must be between 1 and 100 characters');
  }
  if (data.notes !== undefined &&
    (typeof data.notes !== 'string' || data.notes.length > 100)) {
    throw new AppError(400, 'Notes must be at most 100 characters');
  }
  if (data.paymentMethod !== undefined && !getPaymentMethod(data.paymentMethod)) {
    throw new AppError(400, 'Payment method must be upi, card, or cash');
  }

  if (repeat === undefined && !Object.keys(data).length) {
    throw new AppError(400, 'At least one field must be provided for update');
  }

  async function update(session) {
    const existing = await Transaction.findOne({ _id: id, userId, deletedAt: null }).session(session);
    if (!existing) {
      throw new AppError(404, 'Transaction not found');
    }
    if (existing.isInitial && (repeat !== undefined || Object.keys(data).some((field) => field !== 'amount'))) {
      throw new AppError(400, 'Only the amount of an opening balance transaction can be updated');
    }

    if (data.categoryId !== undefined || data.type !== undefined) {
      const targetCategoryId = data.categoryId ?? existing.categoryId.toString();
      const targetType = data.type ?? existing.type;
      assertValidCategoryForTransaction(targetCategoryId, targetType, existing.isInitial === true);
    }
    if (repeat === undefined) {
      const transaction = await Transaction.findOneAndUpdate(
        { _id: id, userId, deletedAt: null },
        { $set: data },
        { new: true, runValidators: true },
      );
      if (!transaction) throw new AppError(404, 'Transaction not found');
      const [result] = await serializeTransactions(userId, [transaction]);
      return result;
    }

    let rule = existing.recurringRuleId
      ? await RecurringRule.findOne({ userId, _id: existing.recurringRuleId }).session(session) : null;
    if (existing.recurringRuleId && !rule?.sourceTransactionId.equals(existing._id)) {
      throw new AppError(400, 'Change repeat on the original transaction');
    }
    existing.set(data);
    if (repeat && !rule) {
      rule = await attachRecurringRule(existing, { tzOffsetMinutes, timeOfDay }, session);
    } else {
      if (rule && rule.active !== repeat) {
        rule.active = repeat;
        if (repeat) {
          const today = new Date(Date.now() + rule.tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
          if (rule.nextDueDate <= today) rule.nextDueDate = nextMonthlyDueDate(today, rule.anchorDay);
        }
        await rule.save({ session });
      }
      await existing.save({ session });
    }
    return sanitizeTransaction(existing, rule);
  }

  return repeat === undefined ? update(null) : mongoose.connection.transaction(update);
}

/**
 * Soft-delete a transaction by ID for the authenticated user.
 */
export async function deleteTransaction(userId, id) {
  assertValidObjectId(id);

  const existing = await Transaction.findOne({ _id: id, userId, deletedAt: null });
  if (!existing) {
    throw new AppError(404, 'Transaction not found');
  }
  if (existing.isInitial) {
    throw new AppError(403, 'Opening balance transactions cannot be deleted');
  }

  const transaction = await Transaction.findOneAndUpdate(
    { _id: id, userId, deletedAt: null },
    { $set: { deletedAt: new Date() } },
    { new: true }
  );

  if (!transaction) {
    throw new AppError(404, 'Transaction not found');
  }

  return { id: transaction._id.toString(), deletedAt: transaction.deletedAt };
}
