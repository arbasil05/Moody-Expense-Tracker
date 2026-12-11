# Expense Tracker Backend — Authentication

Production-ready, single-user, cookie-based authentication system built with **Node.js (ES Modules)**, **Express**, and **MongoDB**.

## Architecture

```text
backend/
├── config/
│   └── db.js
├── controllers/
│   └── authController.js
├── middleware/
│   └── authMiddleware.js
├── models/
│   └── User.js
├── routes/
│   └── authRoutes.js
├── services/
│   └── authService.js
├── utils/
│   └── tokenUtils.js
├── server.js
├── package.json
└── .env
```

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` with your own secrets (never commit real secrets):
   - `NODE_ENV` (`development` | `production`)
   - `PORT` (e.g. `5000`)
   - `CLIENT_URL` (explicit frontend origin for CORS, e.g. `http://localhost:5173`)
   - `MONGODB_URI`
   - `JWT_ACCESS_SECRET`
   - `JWT_ACCESS_EXPIRES_IN` (e.g. `15m`)
   - `JWT_REFRESH_SECRET`
   - `JWT_REFRESH_EXPIRES_IN` (e.g. `7d`)
   - `COOKIE_SECRET`
   - `COOKIE_SECURE` (`true` in production HTTPS, `false` in local HTTP)
   - `COOKIE_SAME_SITE` (`lax` | `strict` | `none`)
   - `COOKIE_DOMAIN` (optional, leave empty for localhost)
   - `BCRYPT_SALT_ROUNDS` (e.g. `12`)
   - `BOOTSTRAP_SECRET` (secret required to create the initial single account)
3. Start the server:
   ```bash
   npm run dev
   ```

## Security Model

- **Single-user system**: Only one account can exist. Public registration is disabled; the account is created once via `POST /api/v1/auth/bootstrap` with `BOOTSTRAP_SECRET`.
- **HttpOnly cookies**: `accessToken` and `refreshToken` are stored in `HttpOnly` cookies and never returned in JSON bodies.
- **Refresh-token rotation & reuse detection**: Refresh tokens are SHA-256 hashed in MongoDB. Rotating a refresh token invalidates the previous one; presenting a previously rotated token revokes the entire session.
- **CSRF protection**: State-changing cookie-authenticated routes (`POST /refresh`, `POST /logout`, `PATCH /change-password`) require the `X-CSRF-Token` header to match the `csrfToken` cookie.
- **Rate limiting & Helmet**: Applied to `/bootstrap` and `/login`, with security headers via `helmet`.

## API Endpoints (`/api/v1/auth`)

| Method | Endpoint | Auth | CSRF | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/bootstrap` | No | No | Create the initial account (only if 0 users exist) |
| `POST` | `/login` | No | No | Authenticate with email & password, set cookies |
| `POST` | `/refresh` | Refresh Cookie | Yes | Validate & rotate refresh token |
| `POST` | `/logout` | Refresh Cookie | Yes | Revoke refresh token & clear cookies |
| `GET` | `/me` | Access Cookie | No | Return authenticated user profile |
| `PATCH` | `/change-password` | Access Cookie | Yes | Verify current password, update password, revoke tokens |

## Categories API (`/api/v1/categories`)

All category endpoints require authentication (`accessToken` cookie). State-changing routes (`POST`, `PATCH`, `DELETE`) also require the `X-CSRF-Token` header.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | List categories (filter by `type`, `isArchived`; excludes archived by default) |
| `POST` | `/` | Create a custom category |
| `GET` | `/:id` | Get category details |
| `PATCH` | `/:id` | Update a custom category (`name`, `icon`, `color`) |
| `DELETE` | `/:id` | Delete a custom category (blocked if in use by transactions) |
| `PATCH` | `/:id/archive` | Archive or unarchive a category |

### Example: Create Category (`POST /api/v1/categories`)

Request:
```json
{
  "name": "Subscriptions",
  "type": "expense",
  "icon": "repeat",
  "color": "#6366F1"
}
```

Response (`201`):
```json
{
  "success": true,
  "message": "Category created successfully",
  "data": {
    "category": {
      "id": "6758a1b2c3d4e5f60718293c",
      "name": "Subscriptions",
      "type": "expense",
      "icon": "repeat",
      "color": "#6366F1",
      "isDefault": false,
      "isArchived": false,
      "createdAt": "2026-12-10T18:35:00.000Z",
      "updatedAt": "2026-12-10T18:35:00.000Z"
    }
  }
}
```

## Analytics API (`/api/v1/analytics`)

All analytics endpoints require authentication (`accessToken` cookie) and use MongoDB aggregation pipelines scoped to the authenticated user (excluding soft-deleted transactions). Monetary values are returned in paise (integer).

| Method | Endpoint | Query Parameters | Description |
| --- | --- | --- | --- |
| `GET` | `/overview` | `startDate`, `endDate`, `month`, `year` | Totals, net balance, average daily spending, top category, and previous-period % comparison |
| `GET` | `/trends` | `startDate`, `endDate`, `month`, `year`, `interval` (`daily`\|`weekly`\|`monthly`) | Chart-ready income vs expense trends |
| `GET` | `/category-breakdown` | `startDate`, `endDate`, `month`, `year`, `type` (`expense`\|`income`) | Category-wise totals and percentages |
| `GET` | `/daily` | `startDate`, `endDate`, `month`, `year` | Daily income, expense, transaction count, and average daily expenditure |
| `GET` | `/monthly` | `year` | Monthly income, expense, net savings, and month-over-month % changes |
| `GET` | `/calendar` | `month`, `year` | Daily spending totals and counts for calendar heatmap |
| `GET` | `/payment-methods` | `startDate`, `endDate`, `month`, `year`, `type` | Amount and percentage grouped by payment method |

### Example: Overview (`GET /api/v1/analytics/overview?month=12&year=2026`)

Response (`200`):
```json
{
  "success": true,
  "data": {
    "period": {
      "startDate": "2026-12-01T00:00:00.000Z",
      "endDate": "2026-12-31T23:59:59.999Z"
    },
    "totalIncome": 500000,
    "totalExpenses": 25000,
    "netBalance": 475000,
    "transactionCount": 2,
    "averageDailySpending": 806,
    "highestSpendingCategory": {
      "categoryId": "6758a1b2c3d4e5f60718293a",
      "name": "Food",
      "icon": "utensils",
      "color": "#EF4444",
      "amount": 25000
    },
    "comparison": {
      "previousPeriod": {
        "startDate": "2026-10-31T00:00:00.000Z",
        "endDate": "2026-11-30T23:59:59.999Z"
      },
      "incomeChangePct": 100,
      "expenseChangePct": 100,
      "netBalanceChangePct": 100,
      "transactionCountChangePct": 100
    }
  }
}
```

## Settings & Customization API (`/api/v1/settings`)

All settings endpoints require authentication (`accessToken` cookie). State-changing routes (`PATCH`, `PUT`, `POST`) also require the `X-CSRF-Token` header. Default settings are automatically created on first access.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Get all settings |
| `PATCH` | `/` | Partial update of general settings |
| `GET` | `/theme` | Get theme configuration |
| `PUT` | `/theme` | Partial update of theme configuration |
| `GET` | `/background` | Get background configuration (React Bits compatible) |
| `PUT` | `/background` | Partial update of background configuration |
| `GET` | `/typography` | Get typography settings |
| `PUT` | `/typography` | Partial update of typography settings |
| `GET` | `/layout` | Get dashboard layout & widgets |
| `PUT` | `/layout` | Partial update of dashboard layout & widgets |
| `POST` | `/reset` | Reset all settings or a specific `section` to defaults |

### Example: Update Background (`PUT /api/v1/settings/background`)

Request:
```json
{
  "type": "animated",
  "identifier": "aurora",
  "intensity": 75,
  "options": {
    "speed": 1.2,
    "blend": 0.5
  }
}
```

Response (`200`):
```json
{
  "success": true,
  "message": "background settings updated successfully",
  "data": {
    "background": {
      "type": "animated",
      "identifier": "aurora",
      "enabled": true,
      "primaryColor": "#0F172A",
      "secondaryColor": "#1E293B",
      "intensity": 75,
      "blur": 0,
      "overlayOpacity": 0.3,
      "options": {
        "speed": 1.2,
        "blend": 0.5
      }
    }
  }
}
```
