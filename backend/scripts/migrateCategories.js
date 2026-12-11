import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { CATEGORY_BY_ID, CATEGORIES } from '../config/categories.js';

dotenv.config();

const MIGRATION_ID = 'fixed-category-ids-v1';
const EXPENSE_ALIASES = new Map([
  ['travel', 'transport'],
  ['transportation', 'transport'],
  ['commute', 'transport'],
  ['fuel', 'transport'],
  ['cab', 'transport'],
  ['taxi', 'transport'],
  ['bus', 'transport'],
  ['train', 'transport'],
  ['groceries', 'food'],
  ['grocery', 'food'],
  ['restaurant', 'food'],
  ['restaurants', 'food'],
  ['snacks', 'food'],
  ['dining', 'food'],
  ['dining out', 'food'],
  ['meals', 'food'],
  ['health', 'medical'],
  ['healthcare', 'medical'],
  ['pharmacy', 'medical'],
  ['doctor', 'medical'],
  ['medicine', 'medical'],
  ['medical expenses', 'medical'],
  ['entertainment', 'other'],
  ['education', 'other'],
  ['family', 'other'],
  ['personal care', 'other'],
  ['personal', 'other'],
  ['others', 'other'],
]);
const INCOME_ALIASES = new Map([
  ['freelance', 'side_income'],
  ['business', 'side_income'],
  ['consulting', 'side_income'],
  ['gig work', 'side_income'],
  ['self employment', 'side_income'],
  ['gifts', 'allowance'],
  ['pocket money', 'allowance'],
  ['refund', 'refunds'],
  ['cashback', 'refunds'],
  ['cash back', 'refunds'],
  ['returns', 'refunds'],
  ['reimbursement', 'refunds'],
  ['tax refund', 'refunds'],
  ['investments', 'other_income'],
]);

function normalizeName(name) {
  return String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function isValidStoredCategory(categoryId, type, isInitial) {
  const category = CATEGORY_BY_ID.get(String(categoryId));
  if (!category) return false;
  if (isInitial) return type === 'income' && category.id === 'opening_balance';
  return category.type === type;
}

function mapCategoryId(transaction, categoryName) {
  if (transaction.isInitial === true && transaction.type === 'income') {
    return 'opening_balance';
  }

  const normalizedName = normalizeName(categoryName);
  const exactCategory = CATEGORIES.find((category) =>
    category.type === transaction.type && normalizeName(category.label) === normalizedName,
  );
  if (exactCategory) return exactCategory.id;

  const aliases = transaction.type === 'income' ? INCOME_ALIASES : EXPENSE_ALIASES;
  const alias = aliases.get(normalizedName);
  if (alias) return alias;
  return transaction.type === 'income' ? 'other_income' : 'other';
}

async function backupRecord(collection, id, record) {
  await collection.updateOne(
    { _id: id },
    { $setOnInsert: record },
    { upsert: true },
  );
}

async function migrate() {
  const database = mongoose.connection.db;
  const transactions = database.collection('transactions');
  const categories = database.collection('categories');
  const backups = database.collection('categoryMigrationBackups');
  const oldCategories = await categories.find({}).toArray();
  const categoryById = new Map(oldCategories.map((category) => [String(category._id), category]));
  const changes = new Map();
  let changedCount = 0;

  for (const category of oldCategories) {
    await backupRecord(backups, `${MIGRATION_ID}:category:${category._id}`, {
      migration: MIGRATION_ID,
      recordType: 'category',
      original: category,
      backedUpAt: new Date(),
    });
  }

  for await (const transaction of transactions.find({})) {
    if (isValidStoredCategory(transaction.categoryId, transaction.type, transaction.isInitial)) {
      continue;
    }

    const oldCategoryId = String(transaction.categoryId ?? '');
    const oldCategory = categoryById.get(oldCategoryId);
    const oldName = oldCategory?.name
      || CATEGORY_BY_ID.get(oldCategoryId)?.label
      || oldCategoryId
      || '(missing)';
    const categoryId = mapCategoryId(transaction, oldName);

    await backupRecord(backups, `${MIGRATION_ID}:transaction:${transaction._id}`, {
      migration: MIGRATION_ID,
      recordType: 'transaction',
      original: transaction,
      previousCategoryName: oldName,
      newCategoryId: categoryId,
      backedUpAt: new Date(),
    });

    const transactionFilter = { _id: transaction._id };
    if (Object.prototype.hasOwnProperty.call(transaction, 'categoryId')) {
      transactionFilter.categoryId = transaction.categoryId;
    } else {
      transactionFilter.categoryId = { $exists: false };
    }

    const result = await transactions.updateOne(transactionFilter, { $set: { categoryId } });
    if (result.modifiedCount !== 1) {
      throw new Error(`Could not migrate transaction ${transaction._id}; category data was left intact.`);
    }

    const key = `${transaction.type}:${oldName} -> ${categoryId}`;
    changes.set(key, (changes.get(key) || 0) + 1);
    changedCount += 1;
  }

  const categoriesCollectionExists = await database
    .listCollections({ name: 'categories' }, { nameOnly: true })
    .hasNext();
  if (categoriesCollectionExists) {
    await categories.drop();
  }

  console.log(`Migrated ${changedCount} transactions.`);
  for (const [mapping, count] of changes) console.log(`${mapping}: ${count}`);
  console.log(`Backups are stored in the ${backups.collectionName} collection.`);
  console.log('Removed the old per-user categories collection.');
}

try {
  await connectDB();
  await migrate();
} catch (error) {
  console.error(`Category migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
