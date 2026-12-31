# Subscription-system
# Subscription API

A TypeScript REST API with SQLite persistence for subscription plan and subscriber management. This starter provides management endpoints only; it does not charge customers or integrate with a payment provider.

## Requirements

- Node.js 20.19+ (tested with Node.js 24)
- npm

## Run locally

```powershell
npm install
npm run dev
```

The API listens on `http://localhost:3000` by default. Set `PORT` to choose another port. SQLite creates `data/subscriptions.db` automatically.

## Endpoints

### Plans

- `GET /api/plans` — list plans
- `POST /api/plans` — create a plan
- `GET /api/plans/:id` — get a plan
- `PUT /api/plans/:id` — replace a plan
- `DELETE /api/plans/:id` — delete a plan; returns `409` if subscriptions reference it

Example plan body:

```json
{
  "name": "Standard",
  "description": "Standard access",
  "priceCents": 1200,
  "billingInterval": "monthly",
  "active": true
}
```

Prices are integer minor units (for example, `1200` means `$12.00` for a USD-based client). `billingInterval` is `monthly` or `yearly`.

### Subscriptions

- `GET /api/subscriptions` — list subscriptions; optional `?status=active|canceled|expired`
- `POST /api/subscriptions` — create a subscription
- `GET /api/subscriptions/:id` — get a subscription
- `PATCH /api/subscriptions/:id` — update supplied fields
- `DELETE /api/subscriptions/:id` — delete a subscription record

Example subscription body:

```json
{
  "planId": 1,
  "customerName": "Ada Lovelace",
  "customerEmail": "ada@example.com",
  "startDate": "2026-01-15",
  "endDate": null,
  "status": "active"
}
```

Dates use `YYYY-MM-DD`; `endDate` must not precede `startDate`. New subscriptions require an active plan. Status values are `active`, `canceled`, or `expired`.

## Verify

```powershell
npm test
npm run build
```
