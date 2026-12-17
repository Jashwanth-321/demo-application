# Threadline — clothing e-commerce

A small clothing store with a vanilla HTML/CSS/JS storefront, an Express JSON API, and a PostgreSQL database. No build step is needed.

## Features

- Browse, filter by category, search, and sort the catalogue
- Product pages with size selection and stock awareness
- Account registration and login (JWT)
- Cart with quantity updates; cart access requires login
- Checkout with shipping details (cash on delivery) and stock checks
- Order history

## Tech stack

- Node.js 20+, Express 5
- PostgreSQL via `pg` (connection string in `DATABASE_URL`)
- bcryptjs for password hashing, jsonwebtoken for sessions
- node:test + supertest for API tests

## Setup

```bash
npm install
DATABASE_URL=postgres://user:password@localhost:5432/threadline npm start
```

Open http://localhost:3000. The tables are created and the database is seeded with sample products on first run.

### Environment variables

| Variable         | Default            | Notes                                                                                   |
| ---------------- | ------------------ | --------------------------------------------------------------------------------------- |
| `DATABASE_URL`   | none (required)    | PostgreSQL connection string, e.g. `postgres://user:pass@host:5432/threadline`          |
| `PORT`           | `3000`             | HTTP port                                                                               |
| `JWT_SECRET`     | random per process | Set this in production, otherwise sessions reset on restart                             |
| `SERVE_FRONTEND` | `true`             | Set `false` on the API host so it only serves `/api/*`                                  |
| `CORS_ORIGIN`    | empty              | Comma-separated frontend origins allowed to call the API, e.g. `https://threadline.netlify.app` |

## Deployment (three parts)

The app runs as three separately deployed parts:

1. **Frontend** (`public/`): static files, deployed to Netlify. `netlify.toml` publishes `public/`. Before deploying, set `apiBase` in [public/js/config.js](public/js/config.js) to the API's public URL. Leave it empty when the platform proxies `/api` to the API service.
2. **API** (`server/`): Node service started with `npm start`. Set `DATABASE_URL` to the database service's connection string, `SERVE_FRONTEND=false`, `CORS_ORIGIN` to the frontend URL, and `JWT_SECRET`. Health check: `GET /api/health`.
3. **Database**: PostgreSQL 17 (`postgres:17-alpine` on the platform). The API creates its tables on startup, so the database only needs to be reachable through `DATABASE_URL`.

Frontend and API are connected through the `apiBase` setting and the `CORS_ORIGIN` variable. Both must point at each other's public URLs.

Running `npm start` without these variables still serves the frontend and API from one process, which is the local development setup.

## Scripts

- `npm start`: run the server
- `npm run dev`: run with file watching
- `npm run seed`: seed the sample catalogue (no-op if products already exist); needs `DATABASE_URL`
- `npm test`: run the API tests; needs `DATABASE_URL` pointing at a disposable database, because the tests truncate all tables

## API overview

| Method | Path                  | Auth | Description                            |
| ------ | --------------------- | ---- | -------------------------------------- |
| POST   | `/api/auth/register`  | no   | Create an account                      |
| POST   | `/api/auth/login`     | no   | Log in, returns a token                |
| GET    | `/api/auth/me`        | yes  | Current user                           |
| GET    | `/api/products`       | no   | List; supports `category`, `q`, `sort` |
| GET    | `/api/products/:slug` | no   | Product detail with variants and stock |
| GET    | `/api/cart`           | yes  | Cart with totals                       |
| POST   | `/api/cart/items`     | yes  | Add an item (`variantId`, `quantity`)  |
| PATCH  | `/api/cart/items/:id` | yes  | Change quantity                        |
| DELETE | `/api/cart/items/:id` | yes  | Remove an item                         |
| POST   | `/api/orders`         | yes  | Checkout the cart                      |
| GET    | `/api/orders`         | yes  | Order history                          |
| GET    | `/api/orders/:id`     | yes  | Order detail                           |

Authenticated routes expect `Authorization: Bearer <token>`.

## Business rules

- Prices are in INR. Shipping is free at ₹1,999 or more, otherwise ₹99.
- Up to 10 units per line item.
- Checkout is cash on delivery, a placeholder with no payment gateway.
