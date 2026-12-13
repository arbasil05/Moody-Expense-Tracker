import cookieParser from 'cookie-parser';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import { connectDB } from './config/db.js';
import { errorHandler } from './middleware/authMiddleware.js';
import RecurringRule from './models/RecurringRule.js';
import Transaction from './models/Transaction.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import authRoutes from './routes/authRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import transactionRoutes from './routes/transactionRoutes.js';
import recurringRoutes from './routes/recurringRoutes.js';

dotenv.config();

const REQUIRED_ENV_VARS = [
  'NODE_ENV',
  'PORT',
  'CLIENT_URL',
  'MONGODB_URI',
  'JWT_ACCESS_SECRET',
  'JWT_ACCESS_EXPIRES_IN',
  'JWT_REFRESH_SECRET',
  'JWT_REFRESH_EXPIRES_IN',
  'COOKIE_SECRET',
  'COOKIE_SECURE',
  'COOKIE_SAME_SITE',
  'BCRYPT_SALT_ROUNDS',
  'BOOTSTRAP_SECRET',
];

function validateEnv() {
  const missing = REQUIRED_ENV_VARS.filter((key) =>
    !(key === 'PORT' && process.env.VERCEL) && !process.env[key]?.trim()
  );
  if (missing.length > 0) {
    console.error(`Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
}

validateEnv();

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser(process.env.COOKIE_SECRET));

app.get('/api/v1/health', (req, res) => {
  res.status(200).json({ success: true, message: 'OK' });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/transactions', transactionRoutes);
app.use('/api/v1/recurring', recurringRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5000;

await connectDB();
await Promise.all([RecurringRule.init(), Transaction.init()]);

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
  });
}

export default app;
