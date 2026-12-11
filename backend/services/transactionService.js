import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import { AppError } from './authService.js';

function assertValidObjectId(id, label = 'Transaction ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}`);
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeTransaction(doc) {
  return {
    id: doc._id.toString(),
    type: doc.type,
    amount: doc.amount,
    categoryId: doc.categoryId.toString(),
    description: doc.description,
    date: doc.date,
    paymentMethod: doc.paymentMethod,
    notes: doc.notes,
    clientId: doc.clientId,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function assertValidCategoryForTransaction(userId, categoryId, transactionType) {
  assertValidObjectId(categoryId, 'Category ID');
  const category = await Category.findOne({ _id: categoryId, userId });
  if (!category) {
    throw new AppError(404, 'Category not found');
  }
  if (category.isArchived) {
    throw new AppError(400, 'Cannot use an archived category');
  }
  if (category.type !== transactionType) {
    throw new AppError(
      400,
      `Category type "${category.type}" does not match transaction type "${transactionType}"`
    );
  }
}

/**
 * Create a new transaction for the authenticated user.
 * Prevents duplicate transactions using clientId.
 */
export async function createTransaction(userId, data) {
  await assertValidCategoryForTransaction(userId, data.categoryId, data.type);

  const existing = await Transaction.findOne({ userId, clientId: data.clientId });
  if (existing) {
    throw new AppError(409, 'Transaction with this clientId already exists');
  }

  const transaction = await Transaction.create({
    ...data,
    userId,
  });

  return sanitizeTransaction(transaction);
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
    sortBy = 'date',
    sortOrder = 'desc',
  } = query;

  const filter = { userId, deletedAt: null };

  if (type) {
    filter.type = type;
  }

  if (categoryId) {
    assertValidObjectId(categoryId, 'Category ID');
    filter.categoryId = categoryId;
  }

  if (paymentMethod) {
    filter.paymentMethod = paymentMethod;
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
    transactions: docs.map(sanitizeTransaction),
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

  return sanitizeTransaction(transaction);
}

/**
 * Update a non-deleted transaction by ID for the authenticated user.
 */
export async function updateTransaction(userId, id, data) {
  assertValidObjectId(id);

  const existing = await Transaction.findOne({ _id: id, userId, deletedAt: null });
  if (!existing) {
    throw new AppError(404, 'Transaction not found');
  }

  if (data.categoryId !== undefined || data.type !== undefined) {
    const targetCategoryId = data.categoryId ?? existing.categoryId.toString();
    const targetType = data.type ?? existing.type;
    await assertValidCategoryForTransaction(userId, targetCategoryId, targetType);
  }

  const transaction = await Transaction.findOneAndUpdate(
    { _id: id, userId, deletedAt: null },
    { $set: data },
    { new: true, runValidators: true }
  );

  return sanitizeTransaction(transaction);
}

/**
 * Soft-delete a transaction by ID for the authenticated user.
 */
export async function deleteTransaction(userId, id) {
  assertValidObjectId(id);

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
