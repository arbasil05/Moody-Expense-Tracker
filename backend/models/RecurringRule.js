import mongoose from 'mongoose';
import { CATEGORY_IDS } from '../config/categories.js';
import { PAYMENT_METHOD_IDS } from '../config/paymentMethods.js';

const recurringRuleSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['expense', 'income'], required: true },
  amount: { type: Number, min: 1, validate: Number.isSafeInteger, required: true },
  categoryId: { type: String, enum: CATEGORY_IDS, required: true },
  paymentMethod: { type: String, enum: PAYMENT_METHOD_IDS },
  note: { type: String, required: true, maxlength: 200 },
  anchorDay: { type: Number, min: 1, max: 31, validate: Number.isInteger, required: true },
  timeOfDay: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true },
  tzOffsetMinutes: { type: Number, min: -840, max: 840, validate: Number.isInteger, required: true },
  nextDueDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/, required: true },
  active: { type: Boolean, default: true },
  sourceTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true },
}, { timestamps: { updatedAt: false } });

recurringRuleSchema.index({ userId: 1, active: 1, nextDueDate: 1 });

export default mongoose.model('RecurringRule', recurringRuleSchema);
