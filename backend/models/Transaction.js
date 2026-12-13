import mongoose from 'mongoose';
import { CATEGORY_BY_ID, CATEGORY_IDS } from '../config/categories.js';
import { PAYMENT_METHOD_IDS } from '../config/paymentMethods.js';

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    type: {
      type: String,
      enum: {
        values: ['income', 'expense'],
        message: 'Type must be either income or expense',
      },
      required: [true, 'Transaction type is required'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [1, 'Amount must be a positive integer'],
      validate: {
        validator: Number.isInteger,
        message: 'Amount must be an integer in smallest currency unit (paise)',
      },
    },
    categoryId: {
      type: String,
      enum: {
        values: CATEGORY_IDS,
        message: 'Category must be one of the fixed category ids',
      },
      required: [true, 'Category ID is required'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [1, 'Description cannot be empty'],
      maxlength: [200, 'Description must be at most 200 characters'],
    },
    date: {
      type: Date,
      required: [true, 'Date is required'],
    },
    paymentMethod: {
      type: String,
      enum: {
        values: PAYMENT_METHOD_IDS,
        message: 'Payment method must be upi, card, or cash',
      },
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Notes must be at most 1000 characters'],
      default: '',
    },
    isInitial: {
      type: Boolean,
      default: false,
    },
    recurringRuleId: { type: mongoose.Schema.Types.ObjectId, ref: 'RecurringRule' },
    dueDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    clientId: {
      type: String,
      required: [true, 'Client ID is required'],
      trim: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

transactionSchema.pre('validate', function validateCategory() {
  const category = CATEGORY_BY_ID.get(this.categoryId);
  if (!category) return;

  if (this.isInitial === true) {
    if (this.type !== 'income' || category.id !== 'opening_balance') {
      this.invalidate('categoryId', 'Opening balance is reserved for initial income transactions');
    }
  } else if (category.type !== this.type || category.type === 'system') {
    this.invalidate('categoryId', `Category "${category.label}" is not valid for ${this.type} transactions`);
  }
});

transactionSchema.index({ userId: 1, clientId: 1 }, { unique: true });
transactionSchema.index(
  { userId: 1, isInitial: 1 },
  { name: 'one_opening_balance_per_user', unique: true, partialFilterExpression: { isInitial: true } },
);
transactionSchema.index({ userId: 1, deletedAt: 1, date: -1 });
transactionSchema.index(
  { userId: 1, recurringRuleId: 1, dueDate: 1 },
  { unique: true, partialFilterExpression: { recurringRuleId: { $exists: true } } },
);

const Transaction = mongoose.model('Transaction', transactionSchema);

export default Transaction;
