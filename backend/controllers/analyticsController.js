import {
  getCalendarAnalytics,
  getCategoryBreakdown,
  getDailyAnalytics,
  getMonthlyAnalytics,
  getOverview,
  getPaymentMethodBreakdown,
  getRangeAnalytics,
  getTrends,
} from '../services/analyticsService.js';
import { ensureRecurringUpToDate, resolveTodayLocal } from '../services/recurringService.js';

export async function overview(req, res, next) {
  try {
    const recurringCreated = await ensureRecurringUpToDate(req.user._id, resolveTodayLocal(req.query.today));
    const data = await getOverview(req.user._id, req.query);
    res.status(200).json({ success: true, data: { ...data, recurringCreated } });
  } catch (error) {
    next(error);
  }
}

export async function trends(req, res, next) {
  try {
    const data = await getTrends(req.user._id, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function categoryBreakdown(req, res, next) {
  try {
    const data = await getCategoryBreakdown(req.user._id, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function daily(req, res, next) {
  try {
    const data = await getDailyAnalytics(req.user._id, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function monthly(req, res, next) {
  try {
    const data = await getMonthlyAnalytics(req.user._id, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function calendar(req, res, next) {
  try {
    const data = await getCalendarAnalytics(req.user._id, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function range(req, res, next) {
  try {
    const data = await getRangeAnalytics(req.user._id, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function paymentMethods(req, res, next) {
  try {
    const data = await getPaymentMethodBreakdown(req.user._id, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
