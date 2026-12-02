# NestFinder Backend

REST API for **NestFinder Pro**, a real-estate listing platform. Visitors browse properties and send enquiries; admins manage listings, enquiries and users.

## Tech stack

Node 20+, **Express 5**, **TypeScript** (ESM / NodeNext), **MongoDB + Mongoose**, JWT auth, **Zod** validation, **Pino** logging, **helmet**, **express-rate-limit**, **compression**, **Cloudinary** (images), **Brevo** (email), **Memcachier / in-memory** cache.

## Getting started

```bash
npm install
cp .env.example .env     # fill in the values
npm run dev              # http://localhost:7200
npm run seed:admin       # create the admin account once
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Run with nodemon + tsx |
| `npm run typecheck` | Type-check without emitting |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run the compiled server (`dist/server.js`) |
| `npm run seed:admin` | Create the admin user from `ADMIN_EMAIL` / `ADMIN_PASSWORD` |

`MONGODB_URI` and `JWT_SECRET` are required: the server refuses to start without them. See `.env.example` for everything else.

## Project structure

```
src/
├── config/        keys.ts (env loading + validation), database, logger, cloudinary
├── controllers/   Request handlers, each wrapped in tryCatchWrapper
├── middlewares/   auth, cache, error, rate-limit, schema (zod)
├── models/        Mongoose models (*.model.ts)
├── routes/        Express routers (*.routes.ts)
├── services/      cache.service, property.service, email/ (Brevo + templates)
├── types/         Express type augmentation (req.user)
├── utils/         try-catch-wrapper, response-handler, app-error, tokens
├── validators/    Zod schemas
└── server.ts      App setup and startup
scripts/           seed-admin.ts
```

## Conventions

- **Errors**: controllers are wrapped in `tryCatchWrapper`. Throw `new AppError(message, status)` for expected failures; anything else becomes a 500. The global handler in `error.middleware.ts` also translates Mongoose and JWT errors.
- **Responses** are always `{ success: true, ... }` or `{ success: false, message }`, built with `sendSuccess` / `sendError`.
- **Validation** happens in the route with `validateBody(schema)`; the first problem becomes `message`.
- **Imports** use `.js` extensions (NodeNext ESM).
- **Files** are kebab-case with a role suffix: `property.controller.ts`, `auth.routes.ts`.

## Caching

Public property reads (`GET /api/properties`, `GET /api/properties/:id`) are cached for 60 seconds and return an `x-cache: HIT | MISS` header. With `MEMCACHIER_SERVERS` set the cache is Memcachier, otherwise an in-memory store. Creating, updating or deleting a property clears the `properties` cache immediately, so admins never see stale data. A cache failure never breaks a request.

## API

| Method & path | Access |
| --- | --- |
| `POST /api/auth/register`, `/login`, `/forgot-password`, `/reset-password/:token`; `GET /api/auth/verify-email/:token` | Public (rate limited) |
| `GET /api/auth/me` | Logged in |
| `GET /api/auth/stats`, `/users/count`, `/users/count/all`; `DELETE /api/auth/delete/:id` | Admin |
| `GET /api/properties`, `GET /api/properties/:id` | Public (cached) |
| `GET /api/properties/admin/all`; `POST`, `PUT /:id`, `DELETE /:id` on `/api/properties` | Admin |
| `POST /api/enquiries` | Public (rate limited) |
| `POST /api/contact` | Public (rate limited, honeypot): saves a Contact-page message and emails the admin |
| `GET /api/enquiries`; `PUT`, `DELETE /api/enquiries/:id` | Admin |
| `GET /api/health` (also `/health`) | Public |

Authenticated requests send `Authorization: Bearer <token>`.

## Deployment (Render)

`render.yaml` at the repo root is a Blueprint, so you don't configure the service by hand: in Render choose **New + → Blueprint**, pick this repo, and it reads the build command, start command, health check and env var names from that file. Build is `npm ci && npm run build`, start is `npm start`, health check is `GET /api/health`.

Before connecting the Blueprint, do these three — in this order — because each one fails silently otherwise:

1. **Whitelist Render in MongoDB Atlas.** Atlas → Network Access → Add IP → `0.0.0.0/0` (or Render's static IPs from Settings → Outbound IPs). Skipping this is the single most common reason a deploy reaches "live" while every request times out against the database.
2. **Put a database name in `MONGODB_URI`.** The string must end in `/nestfinder?appName=Cluster0`, not `/?appName=Cluster0`. Without a name, Mongoose silently writes into Atlas's throwaway `test` database.
3. **Fill every `sync: false` var** in the Render dashboard. `MONGODB_URI` and `JWT_SECRET` are hard requirements — `config/keys.ts` throws at boot if they're missing. `JWT_SECRET` is set to `generateValue: true`, so Render mints it once; regenerating it later logs out every user.

Seeding the admin account runs against whichever database `MONGODB_URI` points at. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` on the service first, then run `npm run seed:admin` from Render's Shell tab — the seeder refuses to run without both, and there is no hardcoded fallback.

Two behaviours worth knowing about the free plan: the service sleeps after 15 minutes of inactivity, so the first request after a lull takes roughly 30–50 seconds to wake, and `NODE_ENV=production` disables the pretty local logs in favour of JSON.

Finally, once the frontend is deployed, set `CLIENT_URL` and `CORS_ORIGINS` to its URL. Until then the API only accepts requests from `localhost:5173`, and it logs a warning at boot in production when no real origin is configured.
