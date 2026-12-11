import { Router } from 'express';
import {
  calendar,
  categoryBreakdown,
  daily,
  monthly,
  overview,
  paymentMethods,
  range,
  trends,
} from '../controllers/analyticsController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/overview', overview);
router.get('/trends', trends);
router.get('/category-breakdown', categoryBreakdown);
router.get('/daily', daily);
router.get('/monthly', monthly);
router.get('/calendar', calendar);
router.get('/payment-methods', paymentMethods);
router.get('/range', range);

export default router;
