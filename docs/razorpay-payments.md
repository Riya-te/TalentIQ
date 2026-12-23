# TalentIQ — Razorpay Test Mode Payment Integration

This document describes the server-verified Razorpay integration for **TalentIQ Premium** candidate subscriptions (one-time ₹199/month Test Mode payment, 30-day validity — no recurring UPI mandates in this phase).

> **Fair Hiring Guarantee:** Job applications, application tracking, notifications, and fair hiring consideration remain 100% free. Payment only unlocks optional career-intelligence features.

---

## 1. Payment Architecture

```text
Candidate selects Premium (₹199 / 30 days)
  → React frontend calls POST /api/v1/payments/create-order
  → Express validates planId with Zod & calculates amount server-side (19900 paise INR)
  → Express calls Razorpay Orders API using server-side KEY_ID + KEY_SECRET
  → Express stores pending Payment record (status: "created") in MongoDB
  → Frontend dynamically loads checkout.razorpay.com/v1/checkout.js & opens Checkout
  → Razorpay processes the Test Mode payment and returns order_id, payment_id, signature
  → Frontend sends those fields to POST /api/v1/payments/verify
  → Express verifies HMAC-SHA256(order_id + "|" + payment_id, RAZORPAY_KEY_SECRET)
    using crypto.timingSafeEqual
  → Express persists verifiedAt & subscriptionExpiresAt (+30 days) in MongoDB
  → Frontend refreshes authoritative subscription status from GET /api/v1/payments/plans
```

---

## 2. Environment Variables (`backend/.env` only)

Never put `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` in `frontend/.env`, client source code, logs, or Git.

```env
RAZORPAY_KEY_ID=rzp_test_your_test_key_id
RAZORPAY_KEY_SECRET=your_razorpay_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_razorpay_webhook_secret
```

- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` must be configured together (validated via Zod in `backend/src/config/env.js`).
- `backend/.env` is ignored by `.gitignore`.
- Sensitive keys and signatures are redacted in `backend/src/config/logger.js`.

---

## 3. API Endpoints

All candidate endpoints require `Authorization: Bearer <token>` with role `candidate`.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/payments/plans` | Returns plan catalog, live DB-backed subscription state, recent payment history, and `razorpayConfigured` / `testMode` flags. |
| `POST` | `/api/v1/payments/create-order` | Validates `{ planId }` via Zod `.strict()` (rejects client `amount`), creates Razorpay order in INR paise, saves `Payment` (`created`), returns `{ orderId, amount, currency, keyId, plan }`. Rate-limited (`15 / 15m / user`). |
| `POST` | `/api/v1/payments/verify` | Verifies order ownership + constant-time HMAC-SHA256 signature, handles duplicate verifications idempotently, saves `verifiedAt` and `subscriptionExpiresAt`. |
| `POST` | `/api/v1/payments/failure` | Records checkout cancel/failure without overwriting already-verified/captured payments. |
| `POST` | `/api/v1/payments/webhook` | Raw-body webhook registered **before** `express.json()` in `backend/src/app.js`. Verifies `x-razorpay-signature` via HMAC-SHA256 + `timingSafeEqual`. Handles `payment.captured` (with amount/currency validation) and `payment.failed` idempotently using `x-razorpay-event-id`. |

---

## 4. Subscription Access Control

- Reusable backend helpers live in `backend/src/middleware/requirePremium.js` (`attachSubscription`, `requirePremium`).
- Subscription state is always computed from verified/captured MongoDB `Payment` records where `subscriptionExpiresAt > now`.
- Once `subscriptionExpiresAt` passes, the user automatically reverts to `planId: "free"` (`status: "expired"`).
- Users cannot grant themselves Premium from frontend requests.

---

## 5. How to Test in Razorpay Test Mode

1. Confirm `RAZORPAY_KEY_ID` (starts with `rzp_test_`) and `RAZORPAY_KEY_SECRET` are set in `backend/.env`.
2. Restart the Express backend (`npm --prefix backend run dev`) and React frontend (`npm --prefix frontend run dev`).
3. Log in as a **Candidate** and navigate to `/candidate/premium` (**Premium Plan** in the sidebar).
4. Click **Upgrade to Premium — ₹199**.
5. In Razorpay Test Mode Checkout, choose **Card**, **Netbanking**, or **UPI** using Razorpay's official test credentials (e.g., UPI `success@razorpay` for success, `failure@razorpay` for failure).
6. Confirm the banner displays **"Payment verified! TalentIQ Premium is now active"**, the plan badge switches to **Active**, and the transaction appears in **Payment History**.
7. To test webhooks locally, expose port `5000` with a tunnel tool (e.g. ngrok), register `https://<tunnel>/api/v1/payments/webhook` in the Razorpay Dashboard (**Test Mode → Webhooks**) for `payment.captured` and `payment.failed`, and set the matching `RAZORPAY_WEBHOOK_SECRET` in `backend/.env`.

---

## 6. Switching to Live Mode Later

1. Complete Razorpay account activation and KYC approval in the Razorpay Dashboard.
2. Generate Live Mode keys (`rzp_live_...`) and a separate Live Mode webhook secret.
3. Update `backend/.env` / production hosting secrets with the Live keys (never commit them to Git).
4. Register your production HTTPS webhook URL (`https://<api-domain>/api/v1/payments/webhook`) in Live Mode.
5. Verify one controlled real-money transaction and confirm signature verification, webhook delivery, and receipt handling before opening to users.
