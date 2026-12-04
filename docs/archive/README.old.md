# Oltu Belediyesi Backend API

Backend API for the Oltu Belediyesi Mobile App.

## Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: Express.js
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Auth**: JWT

## Quick Start

### Development (Local)

```bash
# Install dependencies
npm install

# Start PostgreSQL (via Docker)
docker compose up db -d

# Generate Prisma client
npm run db:generate

# Push schema to database
npm run db:push

# Seed sample data
npm run db:seed

# Start dev server
npm run dev
```

Server runs at: http://localhost:3001

### Production (Docker)

```bash
# Start all services
docker compose up -d

# Run migrations
docker compose exec api npx prisma migrate deploy

# Seed data (optional)
docker compose exec api npm run db:seed
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /v1/auth/send-code | Send SMS code |
| POST | /v1/auth/verify-code | Verify & login |
| POST | /v1/auth/refresh | Refresh token |
| GET | /v1/auth/verify | Verify token |
| GET | /v1/posts | List posts |
| GET | /v1/posts/:id | Get post |
| POST | /v1/posts/:id/like | Like post |
| DELETE | /v1/posts/:id/like | Unlike post |
| GET | /v1/posts/:id/comments | List comments |
| POST | /v1/posts/:id/comments | Add comment |
| PATCH | /v1/comments/:id | Edit comment |
| DELETE | /v1/comments/:id | Delete comment |
| GET | /v1/notifications | Get notifications |
| POST | /v1/notifications/read-all | Mark all read |
| GET | /v1/profile | Get profile |
| PATCH | /v1/profile | Update profile |

## SMS Verification

Set `SMS_PROVIDER=mock` for development (codes print to console).

For production, integrate Twilio or NetGSM.
