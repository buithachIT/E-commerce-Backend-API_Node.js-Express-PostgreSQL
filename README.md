# NasShop Backend API

REST API for NasShop, a full-stack e-commerce app, built with **Node.js, Express 5 and PostgreSQL**. It covers accounts, products, cart, vouchers, checkout and orders.

**[Live demo](https://nasshop.nasbui.site)** · **[API docs (Swagger)](https://api-ecommerce.nasbui.site/api-docs/)** · **[Frontend repo](https://github.com/buithachIT/E-commerce-Frontend-Nextjs_Shadcn_Tanstack_Zustand)**

## Technical highlights

- **No overselling.** Checkout locks each product row (`SELECT ... FOR UPDATE`) and deducts stock in the same transaction that creates the order. Rows are always locked in the same order to avoid deadlocks.
- **Prices come from the server.** Totals and voucher discounts are recalculated at checkout, so they never depend on what the client sends.
- **Vouchers cannot be overused.** Usage limits are checked and updated in one SQL statement inside the order transaction. If the last use is already taken, the whole order rolls back.
- **Stolen refresh tokens are detected.** Refresh tokens rotate on every use, and reusing an old one ends the session.
- **Tested and deployed automatically.** Unit tests and a Docker build run on every push, and `main` is deployed to a VPS after they pass.

---

## Features

### Authentication & security
- User registration and login (JWT access + refresh tokens)
- Logout and refresh token rotation (reuse detection)
- **Forgot password** — email reset link with time-limited token
- **Email verification** — verify account via link; resend verification email
- API key middleware (`x-api-key`) with permission checks
- Password hashing with bcrypt

### Product
- Create products by type: **Electronics**, **Clothing** (Factory pattern)
- Update, publish / unpublish, draft / published listings
- Full-text search and public product listing
- Categories: list, assign to products, filter the product listing
- Inventory row created on product creation

### Cart
- Add, update quantity, remove item, clear cart, list items
- Validate published products and stock availability
- Upsert quantity with PostgreSQL `ON CONFLICT`

### Discount
- Shop-created voucher codes (fixed amount / percentage)
- Apply to all shop products or specific products
- Calculate discount amount (`POST /discount/amount`)
- Max uses, per-user limits, minimum order value

### Checkout
- **Order review** before placement: server-side pricing, cart/stock/shop validation, voucher application
- **Place order** (`POST /checkout/order`): 1 shop = 1 order, stock deduction + snapshots in one Postgres transaction

### Orders
- Order history and detail for the buyer, with items and prices as purchased
- Shop order list and status flow: `pending → confirmed → shipped → delivered`
- Cancel (buyer: `pending`; shop: until shipped) returns stock and voucher uses in one transaction
- Cash-on-delivery orders become `paid` when delivered

### Other
- Swagger UI at `/api-docs`
- Centralized error handling + `asyncHandler`

---

## Roadmap

**Auth Phase 1 — done** (see [docs/AUTH_PHASE1.md](docs/AUTH_PHASE1.md))

- [x] Login flow (JWT + refresh token)
- [x] Forgot password (reset via email)
- [x] Email verification + resend
- [x] Profile `GET /shop/me`
- [ ] OAuth (Google / …) — later phase
- [x] `orderByUser`: create order + deduct stock + complete cart (single transaction)
- [ ] Redis lock + inventory reservation
- [x] Unit tests (Jest — stock deduct, order repo, checkout review)
- [x] Docker + GitHub Actions deployment to a VPS (see [docs/DEPLOY.md](docs/DEPLOY.md))
- [ ] Online payment and shipping integration

---

## Tech stack

| Layer | Technology |
|--------|------------|
| Runtime | Node.js |
| Framework | Express 5 |
| Database | PostgreSQL (`pg`) |
| Auth | JWT, bcrypt |
| Email | SMTP (forgot password & verification) |
| Docs | Swagger (OpenAPI 3) |
| Middleware | helmet, cors, morgan, compression |

---

## Architecture

```
src/
├── routes/               # HTTP endpoints
├── controllers/          # Request / response adapters
├── services/             # Business logic
├── models/repositories/  # SQL data access
├── auth/                 # JWT & API key middleware
├── core/                 # Success / error response classes
├── configs/              # DB config, Swagger
├── helpers/              # asyncHandler, transaction helper
└── dbs/                  # Postgres pool init
```

Request flow: **Route → Controller → Service → Repository → PostgreSQL**

---

## Getting started

See also: [Deploy & CI/CD](docs/DEPLOY.md) — Cloudflare + **Nginx Proxy Manager** + VPS.

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- SMTP credentials (for email features)

### 1. Clone & install

```bash
git clone https://github.com/buithachIT/E-commerce-Backend-API_Node.js-Express-PostgreSQL.git
cd E-commerce-Backend-API_Node.js-Express-PostgreSQL
npm install
```

### 2. Environment variables

Create a `.env` file in the project root:

```env
PORT=3055
NODE_ENV=dev

DEV_DB_HOST=localhost
DEV_DB_PORT=5432
DEV_DB_USER=postgres
DEV_DB_PASSWORD=your_password
DEV_DB_NAME=ecommerce

# Email (forgot password & verification)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
MAIL_FROM=noreply@yourapp.com

APP_URL=http://localhost:3055

# Optional: emails link to /verify-email and /reset-password on this site.
# If empty, emails contain the token and the API call instead.
FRONTEND_URL=
```

> All `/v1/api/*` routes require a valid `x-api-key` header. Seed an API key via `docs/schema.sql`.

### 3. Initialize database

With Docker (creates the database and loads `docs/schema.sql` on first start):

```bash
docker compose up -d postgres
```

Or with your own PostgreSQL:

```bash
psql -U postgres -d ecommerce -f docs/schema.sql
```

Optional sample data (development only), a demo shop with 24 published products:

```bash
npm run seed
```

Sample photos come from [Unsplash](https://unsplash.com) under the [Unsplash License](https://unsplash.com/license).

See also: `docs/schema.sql`, `docs/architecture_db.md`.

### 4. Run the server

```bash
# Development (auto reload)
npm run dev

# Unit tests (no DB required — mocked)
npm test
npm run test:watch      # re-run on save
npm run test:coverage   # coverage report

# Production
npm start
```

Default URL: `http://localhost:3055`

---

## API documentation

After starting the server:

- **Swagger UI:** [http://localhost:3055/api-docs](http://localhost:3055/api-docs)
- **OpenAPI JSON:** [http://localhost:3055/api-docs.json](http://localhost:3055/api-docs.json)

### Common headers

| Header | Description |
|--------|-------------|
| `x-api-key` | Required for all `/v1/api/*` routes |
| `authorization` | JWT access token (protected routes) |
| `x-client-id` | User / shop id (protected routes) |

### Main endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/v1/api/shop/check-user-name` | Check if a user name is available |
| POST | `/v1/api/shop/signup` | Register |
| POST | `/v1/api/shop/signin` | Login |
| POST | `/v1/api/shop/logout` | Logout |
| POST | `/v1/api/shop/refresh-token` | Refresh access token |
| POST | `/v1/api/shop/forgot-password` | Send password reset email |
| POST | `/v1/api/shop/reset-password` | Reset password with token |
| POST | `/v1/api/shop/verify-email` | Verify email with token |
| POST | `/v1/api/shop/resend-verification` | Resend verification email |
| GET | `/v1/api/shop/me` | Get current user profile |
| POST | `/v1/api/product` | Create product |
| GET | `/v1/api/category` | List product categories |
| GET | `/v1/api/product/find-all` | List published products (`limit`, `page`, `category=<slug>`) |
| GET | `/v1/api/product/:product_id` | Published product detail |
| GET | `/v1/api/product/manage/:product_id` | Own product detail, drafts included |
| GET / POST / DELETE | `/v1/api/cart` | Cart operations |
| POST / GET | `/v1/api/discount` | Voucher management |
| POST | `/v1/api/discount/amount` | Calculate discount |
| POST | `/v1/api/checkout/review` | Review order before checkout |
| POST | `/v1/api/checkout/order` | Place order (1 shop = 1 order) |
| GET | `/v1/api/order` | Order history of the signed-in buyer (`limit`, `page`) |
| GET | `/v1/api/order/:order_id` | Order detail for the buyer |
| POST | `/v1/api/order/:order_id/cancel` | Buyer cancels a pending order |
| GET | `/v1/api/order/shop` | Orders received by the shop (`status`, `limit`, `page`) |
| PATCH | `/v1/api/order/shop/:order_id/status` | Shop changes the order status |

Sample requests: `src/postman/access.post.http`

---

## Typical flow

1. **Sign up** → receive verification email → **verify email**
2. **Sign in** → get `accessToken`, `refreshToken`, `userId`
3. **Create & publish product** (shop)
4. **Add to cart** (buyer)
5. **Checkout review** with `cartId`, `shop_order_ids`, optional voucher
6. **Place order** → deduct stock, create `orders` + `order_items`, complete cart items

### Forgot password flow

1. `POST /shop/forgot-password` with `{ "email": "..." }`
2. User opens link from email → `POST /shop/reset-password` with `{ "token": "...", "newPassword": "..." }`
3. Sign in with new password

---

## Project docs

| File | Description |
|------|-------------|
| `docs/AUTH_PHASE1.md` | **Auth Phase 1 guide** — verify email, forgot/reset, refresh headers, checklist |
| `docs/DEPLOY.md` | Deploy VPS + NPM + Cloudflare |
| `docs/CI_CD_EXPLAINED.md` | How CI/CD workflows work (explained) |
| `docs/migrations/001_account_email_auth.sql` | Migration: email verify + reset columns |
| `docs/migrations/003_normalize_account_email.sql` | Migration: lowercase account emails |
| `docs/migrations/004_products_missing_columns.sql` | Migration: product slug, publish state, rating and search columns |
| `docs/migrations/005_categories.sql` | Migration: product categories |
| `docs/migrations/006_discount_code_per_shop.sql` | Migration: voucher codes unique per shop |
| `docs/schema.sql` | PostgreSQL schema |
| `docs/architecture_db.md` | Why SQL over NoSQL |

---

## Developer notes

- Placing an order deducts stock from both `products.product_quantity` and `inventories.inven_stock`. Reservation-based stock is not implemented yet.
- Some discount service methods (`delete`, `cancel`) exist but are not exposed as routes yet.

---

## License

ISC
