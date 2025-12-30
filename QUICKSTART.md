# Quick Start Guide

Get the Oltu Belediyesi backend up and running in 5 minutes.

## Prerequisites

- Node.js 18+
- PostgreSQL 14+
- npm or yarn

## Installation

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy the example environment file:

```bash
cp .env.example .env
```

Edit `.env` and update these required fields:

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/oltu_belediyesi?schema=public"
JWT_SECRET="your-secret-min-32-chars-long-change-this"
JWT_REFRESH_SECRET="your-refresh-secret-min-32-chars-long-change-this"
```

**Important:** Generate secure secrets for production:

```bash
# Generate JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate JWT_REFRESH_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Set Up Database

```bash
# Generate Prisma client
npm run db:generate

# Create database tables
npm run db:push

# (Optional) Seed with sample data
npm run db:seed
```

### 4. Create Upload Directories

```bash
mkdir -p uploads/images uploads/videos uploads/profiles
```

### 5. Start Development Server

```bash
npm run dev
```

The server will start at `http://localhost:3001`

## Verify Installation

### Test Health Endpoint

```bash
curl http://localhost:3001/health
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": "2025-12-28T...",
  "environment": "development"
}
```

### Test Authentication Flow

1. **Send verification code:**

```bash
curl -X POST http://localhost:3001/v1/auth/send-code \
  -H "Content-Type: application/json" \
  -d '{"phone":"05551234567"}'
```

2. **Check console logs** for the verification code (in development mode, SMS codes are logged)

3. **Verify code:**

```bash
curl -X POST http://localhost:3001/v1/auth/verify-code \
  -H "Content-Type: application/json" \
  -d '{
    "phone":"05551234567",
    "code":"123456",
    "name":"Test",
    "surname":"User"
  }'
```

4. **Save the token** from the response for authenticated requests

## Create Admin User

To access admin endpoints, promote a user to admin:

### Option 1: Using Prisma Studio

```bash
npx prisma studio
```

1. Open browser at `http://localhost:5555`
2. Click on `users` table
3. Find your user
4. Set `role` to `admin`
5. Save

### Option 2: Using SQL

```bash
# Connect to PostgreSQL
psql -U postgres -d oltu_belediyesi

# Update user role
UPDATE users SET role = 'admin' WHERE phone = '05551234567';
```

## Common Commands

```bash
# Development
npm run dev              # Start dev server with auto-reload
npm run build            # Build TypeScript
npm start                # Start production server

# Database
npm run db:generate      # Generate Prisma client
npm run db:push          # Push schema to database
npm run db:migrate       # Create and apply migration
npm run db:seed          # Seed sample data

# Utilities
npx prisma studio        # Open database GUI
npx prisma format        # Format schema file
npx prisma validate      # Validate schema
```

## Project Structure

```
oltu-belediyesi-backend/
├── src/
│   ├── index.ts                    # Main application
│   ├── lib/
│   │   └── prisma.ts              # Database client
│   ├── middleware/                 # Express middleware
│   │   ├── auth.ts                # Authentication
│   │   ├── admin.ts               # Authorization
│   │   ├── errorHandler.ts       # Error handling
│   │   ├── rateLimiter.ts        # Rate limiting
│   │   ├── sanitize.ts           # Input sanitization
│   │   ├── upload.ts             # File upload
│   │   └── validate.ts           # Request validation
│   ├── routes/                    # API routes
│   │   ├── auth.ts               # Authentication endpoints
│   │   ├── posts.ts              # Post endpoints
│   │   ├── comments.ts           # Comment endpoints
│   │   ├── notifications.ts      # Notification endpoints
│   │   ├── profile.ts            # Profile endpoints
│   │   ├── admin.ts              # Admin endpoints
│   │   └── upload.ts             # Upload endpoints
│   ├── types/                     # TypeScript types
│   ├── utils/                     # Utility functions
│   └── validators/                # Zod validation schemas
├── prisma/
│   └── schema.prisma             # Database schema
├── uploads/                       # Uploaded files
├── .env                          # Environment variables
├── package.json                  # Dependencies
└── tsconfig.json                 # TypeScript config
```

## API Endpoints

### Authentication
- `POST /v1/auth/send-code` - Send SMS verification code
- `POST /v1/auth/verify-code` - Verify code and login
- `POST /v1/auth/refresh` - Refresh access token
- `GET /v1/auth/verify` - Verify current token
- `POST /v1/auth/logout` - Logout and invalidate token

### Posts
- `GET /v1/posts` - List posts (with pagination and filters)
- `GET /v1/posts/:id` - Get single post
- `POST /v1/posts/:id/like` - Like a post
- `DELETE /v1/posts/:id/like` - Unlike a post
- `GET /v1/posts/:id/comments` - Get post comments
- `POST /v1/posts/:id/comments` - Add comment to post

### Comments
- `PATCH /v1/comments/:id` - Update comment (5-min window)
- `DELETE /v1/comments/:id` - Delete comment
- `POST /v1/comments/:id/like` - Like comment
- `DELETE /v1/comments/:id/like` - Unlike comment

### Notifications
- `GET /v1/notifications` - Get user notifications
- `POST /v1/notifications/:id/read` - Mark as read
- `POST /v1/notifications/read-all` - Mark all as read

### Profile
- `GET /v1/profile` - Get user profile
- `PATCH /v1/profile` - Update profile
- `GET /v1/profile/liked-posts` - Get liked posts
- `GET /v1/profile/comments` - Get user comments

### Admin (Requires admin/moderator role)
- `POST /v1/admin/posts` - Create post
- `PATCH /v1/admin/posts/:id` - Update post
- `DELETE /v1/admin/posts/:id` - Delete post
- `DELETE /v1/admin/comments/:id` - Delete any comment
- `GET /v1/admin/stats` - Platform statistics
- `GET /v1/admin/users` - List users
- `PATCH /v1/admin/users/:id/role` - Change user role
- `PATCH /v1/admin/users/:id/status` - Activate/deactivate user

### Upload
- `POST /v1/upload/profile-photo` - Upload profile photo
- `POST /v1/upload/post-media` - Upload post media
- `DELETE /v1/upload/profile-photo` - Remove profile photo

## Authentication

Most endpoints require authentication. Include the JWT token in the Authorization header:

```bash
curl http://localhost:3001/v1/profile \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## Rate Limits

- SMS: 3 per hour
- Auth: 5 per 15 minutes
- Comments: 20 per hour
- Likes: 100 per hour
- Uploads: 10 per hour
- General API: 100 per 15 minutes

## Environment Variables

### Required
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - JWT secret (min 32 chars)
- `JWT_REFRESH_SECRET` - Refresh token secret (min 32 chars)

### Optional
- `PORT` - Server port (default: 3001)
- `NODE_ENV` - Environment (development/production)
- `JWT_EXPIRES_IN` - Access token expiry (default: 1h)
- `JWT_REFRESH_EXPIRES_IN` - Refresh token expiry (default: 7d)
- `CORS_ORIGINS` - Allowed CORS origins (comma-separated)
- `SMS_PROVIDER` - SMS provider (mock/netgsm/twilio)
- `SMS_API_KEY` - SMS API key
- `SMS_API_SECRET` - SMS API secret
- `SMS_FROM` - SMS sender name
- `UPLOAD_DIR` - Upload directory (default: ./uploads)
- `MAX_FILE_SIZE` - Max file size in bytes (default: 5242880 = 5MB)

## Troubleshooting

### Port Already in Use

```bash
# Kill process on port 3001
lsof -ti:3001 | xargs kill -9

# Or change port in .env
PORT=3002
```

### Database Connection Error

1. Check PostgreSQL is running:
```bash
sudo service postgresql status
```

2. Verify connection string in `.env`

3. Check database exists:
```bash
psql -U postgres -l | grep oltu_belediyesi
```

### Prisma Client Not Found

```bash
npm run db:generate
```

### JWT Secret Validation Error

Make sure your JWT secrets are at least 32 characters long and different from each other.

## Next Steps

1. Read the [API Documentation](./API_DOCUMENTATION.md)
2. Review the [Improvements Summary](./IMPROVEMENTS_SUMMARY.md)
3. Check the [Migration Guide](./MIGRATION_GUIDE.md) if upgrading from old version
4. Set up your production environment
5. Configure SMS provider for production

## Support

- Check logs in console for errors
- Use Prisma Studio to inspect database: `npx prisma studio`
- Enable debug logging: `DEBUG=* npm run dev`

## Production Deployment

Before deploying to production:

1. ✅ Change all default secrets
2. ✅ Set `NODE_ENV=production`
3. ✅ Configure proper CORS origins
4. ✅ Set up SMS provider
5. ✅ Enable SSL/TLS
6. ✅ Set up database backups
7. ✅ Configure monitoring
8. ✅ Review security settings
9. ✅ Test all endpoints
10. ✅ Set up error tracking

See [MIGRATION_GUIDE.md](./MIGRATION_GUIDE.md) for detailed production checklist.
