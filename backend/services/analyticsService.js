import mongoose from 'mongoose';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { AppError } from './authService.js';

const getTimezone = () => process.env.REPORTING_TIMEZONE || 'Asia/Kolkata';

function toObjectId(id) {
  return new mongoose.Types.ObjectId(id);
}

function calcPercentageChange(current, previous) {
  if (previous === 0) {
    return current > 0 ? 100 : 0;
  }
  return Number((((current - previous) / previous) * 100).toFixed(2));
}

function resolveDateRange({ startDate, endDate, month, year }) {
  const now = new Date();

  if (startDate || endDate) {
    const start = startDate ? new Date(startDate) : new Date(now.getFullYear(), now.getMonth(), 1);
    const end = endDate ? new Date(endDate) : new Date(now);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new AppError(400, 'Invalid startDate or endDate');
    }
    if (start > end) {
      throw new AppError(400, 'startDate must be before or equal to endDate');
    }
    return { start, end };
  }

  if (month !== undefined) {
    const m = Number(month);
    const y = year !== undefined ? Number(year) : now.getUTCFullYear();
    if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(y) || y < 1970) {
      throw new AppError(400, 'Invalid month or year');
    }
    const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
    return { start, end };
  }

  if (year !== undefined) {
    const y = Number(year);
    if (!Number.isInteger(y) || y < 1970) {
      throw new AppError(400, 'Invalid year');
    }
    const start = new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
    return { start, end };
  }

  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  return { start, end };
}

function buildBaseMatch(userId, start, end, type = null) {
  const match = {
    userId: toObjectId(userId),
    deletedAt: null,
    date: { $gte: start, $lte: end },
  };
  if (type) {
    match.type = type;
  }
  return match;
}

/**
 * 1. Financial overview with previous-period comparison.
 */
export async function getOverview(userId, query) {
  const { start, end } = resolveDateRange(query);
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const todayParts = Object.fromEntries(today.map(({ type, value }) => [type, value]));
  const todayStart = new Date(
    Date.UTC(Number(todayParts.year), Number(todayParts.month) - 1, Number(todayParts.day)) -
      330 * 60 * 1000
  );
  const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000 - 1);
  const durationMs = Math.max(1, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs);

  const days = Math.max(1, Math.ceil(durationMs / (1000 * 60 * 60 * 24)));

  const aggregatePeriod = async (s, e) => {
    const [result] = await Transaction.aggregate([
      { $match: buildBaseMatch(userId, s, e) },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalIncome: {
                  $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] },
                },
                totalExpenses: {
                  $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] },
                },
                transactionCount: { $sum: 1 },
              },
            },
          ],
          topCategory: [
            { $match: { type: 'expense' } },
            { $group: { _id: '$categoryId', amount: { $sum: '$amount' } } },
            { $sort: { amount: -1 } },
            { $limit: 1 },
            {
              $lookup: {
                from: 'categories',
                localField: '_id',
                foreignField: '_id',
                as: 'category',
              },
            },
            { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
            {
              $project: {
                _id: 0,
                categoryId: { $toString: '$_id' },
                name: { $ifNull: ['$category.name', 'Uncategorized'] },
                icon: { $ifNull: ['$category.icon', 'circle-help'] },
                color: { $ifNull: ['$category.color', '#64748B'] },
                amount: 1,
              },
            },
          ],
        },
      },
    ]);

    const totals = result?.totals?.[0] || {
      totalIncome: 0,
      totalExpenses: 0,
      transactionCount: 0,
    };

    return {
      totalIncome: totals.totalIncome,
      totalExpenses: totals.totalExpenses,
      netBalance: totals.totalIncome - totals.totalExpenses,
      transactionCount: totals.transactionCount,
      highestSpendingCategory: result?.topCategory?.[0] || null,
    };
  };

  const [current, previous, todayResult, allTime, user] = await Promise.all([
    aggregatePeriod(start, end),
    aggregatePeriod(prevStart, prevEnd),
    Transaction.aggregate([
      { $match: buildBaseMatch(userId, todayStart, todayEnd, 'expense') },
      { $group: { _id: null, amount: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([
      { $match: { userId: toObjectId(userId), deletedAt: null } },
      { $group: {
        _id: null,
        net: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', { $multiply: ['$amount', -1] }] } },
      } },
    ]),
    User.findById(userId).select('openingBalance').lean(),
  ]);

  return {
    period: { startDate: start, endDate: end },
    totalIncome: current.totalIncome,
    totalExpenses: current.totalExpenses,
    todaySpent: todayResult[0]?.amount || 0,
    // Opening balance is entered in rupees; transaction amounts are stored in paise.
    balance: Math.round((user?.openingBalance ?? 0) * 100) + (allTime[0]?.net ?? 0),
    netBalance: current.netBalance,
    transactionCount: current.transactionCount,
    averageDailySpending: Math.round(current.totalExpenses / days),
    highestSpendingCategory: current.highestSpendingCategory,
    comparison: {
      previousPeriod: { startDate: prevStart, endDate: prevEnd },
      incomeChangePct: calcPercentageChange(current.totalIncome, previous.totalIncome),
      expenseChangePct: calcPercentageChange(current.totalExpenses, previous.totalExpenses),
      netBalanceChangePct: calcPercentageChange(current.netBalance, previous.netBalance),
      transactionCountChangePct: calcPercentageChange(
        current.transactionCount,
        previous.transactionCount
      ),
    },
  };
}

/**
 * 2. Income vs expenses trends (daily, weekly, monthly).
 */
export async function getTrends(userId, query) {
  const { start, end } = resolveDateRange(query);
  const interval = query.interval || 'daily';
  const formats = {
    daily: '%Y-%m-%d',
    weekly: '%Y-W%V',
    monthly: '%Y-%m',
  };

  if (!formats[interval]) {
    throw new AppError(400, 'interval must be daily, weekly, or monthly');
  }

  const rows = await Transaction.aggregate([
    { $match: buildBaseMatch(userId, start, end) },
    {
      $group: {
        _id: {
          $dateToString: {
            format: formats[interval],
            date: '$date',
            timezone: getTimezone(),
          },
        },
        income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
        expense: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        period: '$_id',
        income: 1,
        expense: 1,
        net: { $subtract: ['$income', '$expense'] },
      },
    },
  ]);

  return { interval, period: { startDate: start, endDate: end }, trends: rows };
}

/**
 * 3. Category-wise breakdown for income or expense.
 */
export async function getCategoryBreakdown(userId, query) {
  const { start, end } = resolveDateRange(query);
  const type = query.type || 'expense';
  if (!['income', 'expense'].includes(type)) {
    throw new AppError(400, 'type must be income or expense');
  }

  const rows = await Transaction.aggregate([
    { $match: buildBaseMatch(userId, start, end, type) },
    {
      $group: {
        _id: '$categoryId',
        amount: { $sum: '$amount' },
        transactionCount: { $sum: 1 },
      },
    },
    { $sort: { amount: -1 } },
    {
      $lookup: {
        from: 'categories',
        localField: '_id',
        foreignField: '_id',
        as: 'category',
      },
    },
    { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        categoryId: { $toString: '$_id' },
        name: { $ifNull: ['$category.name', 'Uncategorized'] },
        icon: { $ifNull: ['$category.icon', 'circle-help'] },
        color: { $ifNull: ['$category.color', '#64748B'] },
        amount: 1,
        transactionCount: 1,
      },
    },
  ]);

  const totalAmount = rows.reduce((sum, r) => sum + r.amount, 0);
  const breakdown = rows.map((r) => ({
    ...r,
    percentage: totalAmount > 0 ? Number(((r.amount / totalAmount) * 100).toFixed(2)) : 0,
  }));

  return { type, period: { startDate: start, endDate: end }, totalAmount, breakdown };
}

/**
 * 4. Daily financial activity.
 */
export async function getDailyAnalytics(userId, query) {
  const { start, end } = resolveDateRange(query);

  const days = await Transaction.aggregate([
    { $match: buildBaseMatch(userId, start, end) },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$date',
            timezone: getTimezone(),
          },
        },
        income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
        expense: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
        transactionCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        date: '$_id',
        income: 1,
        expense: 1,
        transactionCount: 1,
      },
    },
  ]);

  const totalExpense = days.reduce((sum, d) => sum + d.expense, 0);
  const averageDailyExpenditure = days.length > 0 ? Math.round(totalExpense / days.length) : 0;

  return {
    period: { startDate: start, endDate: end },
    averageDailyExpenditure,
    days,
  };
}

/**
 * 5. Monthly comparisons for a given year.
 */
export async function getMonthlyAnalytics(userId, query) {
  const year = query.year !== undefined ? Number(query.year) : new Date().getUTCFullYear();
  if (!Number.isInteger(year) || year < 1970) {
    throw new AppError(400, 'Invalid year');
  }

  const { start, end } = resolveDateRange({ year });

  const rows = await Transaction.aggregate([
    { $match: buildBaseMatch(userId, start, end) },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m',
            date: '$date',
            timezone: getTimezone(),
          },
        },
        income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
        expense: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        month: '$_id',
        income: 1,
        expense: 1,
        netSavings: { $subtract: ['$income', '$expense'] },
      },
    },
  ]);

  const months = rows.map((row, idx) => {
    const prev = idx > 0 ? rows[idx - 1] : null;
    return {
      ...row,
      incomeChangePct: prev ? calcPercentageChange(row.income, prev.income) : 0,
      expenseChangePct: prev ? calcPercentageChange(row.expense, prev.expense) : 0,
    };
  });

  return { year, months };
}

/**
 * 6. Calendar spending heatmap for a requested month.
 */
export async function getCalendarAnalytics(userId, query) {
  const now = new Date();
  const month = query.month !== undefined ? Number(query.month) : now.getUTCMonth() + 1;
  const year = query.year !== undefined ? Number(query.year) : now.getUTCFullYear();

  const { start, end } = resolveDateRange({ month, year });

  const days = await Transaction.aggregate([
    { $match: buildBaseMatch(userId, start, end, 'expense') },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$date',
            timezone: getTimezone(),
          },
        },
        totalSpending: { $sum: '$amount' },
        transactionCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    {
      $project: {
        _id: 0,
        date: '$_id',
        totalSpending: 1,
        transactionCount: 1,
      },
    },
  ]);

  return { month, year, days };
}

export async function getRangeAnalytics(userId, query) {
  const { from, to } = query;
  const tzOffset = Number(query.tzOffset);
  const start = new Date(from);
  const end = new Date(to);

  if (!from || !to || query.tzOffset === undefined ||
      Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
    throw new AppError(400, 'A valid from, to, and tzOffset are required');
  }
  if (!Number.isInteger(tzOffset) || tzOffset < -720 || tzOffset > 840) {
    throw new AppError(400, 'tzOffset must be an integer offset in minutes from UTC');
  }

  const absoluteOffset = Math.abs(tzOffset);
  const sign = tzOffset >= 0 ? '+' : '-';
  const timezone = `${sign}${String(Math.floor(absoluteOffset / 60)).padStart(2, '0')}:${String(absoluteOffset % 60).padStart(2, '0')}`;
  const [result] = await Transaction.aggregate([
    {
      $match: {
        userId: toObjectId(userId),
        deletedAt: null,
        type: 'expense',
        date: { $gte: start, $lt: end },
      },
    },
    {
      $facet: {
        daily: [
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: '$date',
                  timezone,
                },
              },
              total: { $sum: '$amount' },
            },
          },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, date: '$_id', total: 1 } },
        ],
        categories: [
          {
            $lookup: {
              from: 'categories',
              localField: 'categoryId',
              foreignField: '_id',
              as: 'category',
            },
          },
          { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
          {
            $group: {
              _id: { $ifNull: ['$category.name', 'Uncategorized'] },
              total: { $sum: '$amount' },
            },
          },
          { $sort: { total: -1, _id: 1 } },
          { $project: { _id: 0, name: '$_id', total: 1 } },
        ],
      },
    },
  ]);

  return {
    daily: result?.daily || [],
    categories: result?.categories || [],
  };
}

/**
 * 7. Payment method breakdown.
 */
export async function getPaymentMethodBreakdown(userId, query) {
  const { start, end } = resolveDateRange(query);
  const type = query.type || null;
  if (type && !['income', 'expense'].includes(type)) {
    throw new AppError(400, 'type must be income or expense');
  }

  const rows = await Transaction.aggregate([
    { $match: buildBaseMatch(userId, start, end, type) },
    {
      $group: {
        _id: '$paymentMethod',
        amount: { $sum: '$amount' },
        transactionCount: { $sum: 1 },
      },
    },
    { $sort: { amount: -1 } },
    {
      $project: {
        _id: 0,
        paymentMethod: '$_id',
        amount: 1,
        transactionCount: 1,
      },
    },
  ]);

  const totalAmount = rows.reduce((sum, r) => sum + r.amount, 0);
  const breakdown = rows.map((r) => ({
    ...r,
    percentage: totalAmount > 0 ? Number(((r.amount / totalAmount) * 100).toFixed(2)) : 0,
  }));

  return { period: { startDate: start, endDate: end }, totalAmount, breakdown };
}
