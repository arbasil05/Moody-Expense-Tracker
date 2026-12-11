import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import { AppError } from './authService.js';

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Food', icon: 'utensils', color: '#EF4444' },
  { name: 'Transportation', icon: 'car', color: '#F97316' },
  { name: 'Shopping', icon: 'shopping-bag', color: '#EC4899' },
  { name: 'Entertainment', icon: 'film', color: '#8B5CF6' },
  { name: 'Bills', icon: 'receipt', color: '#6366F1' },
  { name: 'Healthcare', icon: 'heart-pulse', color: '#14B8A6' },
  { name: 'Education', icon: 'graduation-cap', color: '#3B82F6' },
  { name: 'Family', icon: 'users', color: '#F59E0B' },
  { name: 'Personal Care', icon: 'sparkles', color: '#D946EF' },
  { name: 'Others', icon: 'circle-ellipsis', color: '#64748B' },
];

const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Salary', icon: 'briefcase', color: '#10B981' },
  { name: 'Freelance', icon: 'laptop', color: '#06B6D4' },
  { name: 'Business', icon: 'building-2', color: '#0EA5E9' },
  { name: 'Investments', icon: 'trending-up', color: '#22C55E' },
  { name: 'Gifts', icon: 'gift', color: '#A855F7' },
  { name: 'Other Income', icon: 'wallet', color: '#84CC16' },
];

function assertValidObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid Category ID');
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeCategory(doc) {
  return {
    id: doc._id.toString(),
    name: doc.name,
    type: doc.type,
    icon: doc.icon,
    color: doc.color,
    isDefault: doc.isDefault,
    isArchived: doc.isArchived,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Seed default categories for a newly bootstrapped user (idempotent).
 */
export async function seedDefaultCategories(userId) {
  const existingDefaults = await Category.countDocuments({ userId, isDefault: true });
  if (existingDefaults > 0) {
    return;
  }

  const docs = [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      ...c,
      userId,
      type: 'expense',
      isDefault: true,
      isArchived: false,
    })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
      ...c,
      userId,
      type: 'income',
      isDefault: true,
      isArchived: false,
    })),
  ];

  await Category.insertMany(docs);
}

/**
 * List categories for the authenticated user.
 * Excludes archived categories by default unless isArchived=true is passed.
 */
export async function listCategories(userId, query) {
  const { type, isArchived } = query;
  const filter = { userId };

  if (type) {
    filter.type = type;
  }

  if (isArchived === 'true' || isArchived === true) {
    filter.isArchived = true;
  } else {
    filter.isArchived = false;
  }

  const docs = await Category.find(filter).sort({ isDefault: -1, name: 1 });
  return docs.map(sanitizeCategory);
}

/**
 * Create a custom category.
 */
export async function createCategory(userId, data) {
  const duplicate = await Category.findOne({
    userId,
    type: data.type,
    name: new RegExp(`^${escapeRegex(data.name.trim())}$`, 'i'),
  });

  if (duplicate) {
    throw new AppError(409, `Category "${data.name}" already exists for ${data.type}`);
  }

  const category = await Category.create({
    ...data,
    userId,
    isDefault: false,
    isArchived: false,
  });

  return sanitizeCategory(category);
}

/**
 * Get a single category by ID.
 */
export async function getCategoryById(userId, id) {
  assertValidObjectId(id);

  const category = await Category.findOne({ _id: id, userId });
  if (!category) {
    throw new AppError(404, 'Category not found');
  }

  return sanitizeCategory(category);
}

/**
 * Update a custom category's name, icon, or color.
 * Default categories cannot be modified.
 */
export async function updateCategory(userId, id, data) {
  assertValidObjectId(id);

  const category = await Category.findOne({ _id: id, userId });
  if (!category) {
    throw new AppError(404, 'Category not found');
  }

  if (category.isDefault) {
    throw new AppError(403, 'Default categories cannot be modified');
  }

  if (data.name && data.name.trim().toLowerCase() !== category.name.toLowerCase()) {
    const duplicate = await Category.findOne({
      _id: { $ne: id },
      userId,
      type: category.type,
      name: new RegExp(`^${escapeRegex(data.name.trim())}$`, 'i'),
    });
    if (duplicate) {
      throw new AppError(409, `Category "${data.name}" already exists for ${category.type}`);
    }
  }

  if (data.name !== undefined) category.name = data.name;
  if (data.icon !== undefined) category.icon = data.icon;
  if (data.color !== undefined) category.color = data.color;

  await category.save();
  return sanitizeCategory(category);
}

/**
 * Delete a custom category if it is not referenced by any active transaction.
 * Default categories cannot be deleted.
 */
export async function deleteCategory(userId, id) {
  assertValidObjectId(id);

  const category = await Category.findOne({ _id: id, userId });
  if (!category) {
    throw new AppError(404, 'Category not found');
  }

  if (category.isDefault) {
    throw new AppError(403, 'Default categories cannot be deleted');
  }

  const inUse = await Transaction.exists({ userId, categoryId: id, deletedAt: null });
  if (inUse) {
    throw new AppError(
      409,
      'Cannot delete category because it is referenced by existing transactions'
    );
  }

  await category.deleteOne();
  return { id: category._id.toString() };
}

/**
 * Archive or unarchive a category.
 */
export async function archiveCategory(userId, id, isArchived) {
  assertValidObjectId(id);

  const category = await Category.findOne({ _id: id, userId });
  if (!category) {
    throw new AppError(404, 'Category not found');
  }

  category.isArchived = typeof isArchived === 'boolean' ? isArchived : !category.isArchived;
  await category.save();

  return sanitizeCategory(category);
}
