# Database Performance & Indexes

This document describes the database indexing strategy for optimal query performance.

## Current Indexes

The Prisma schema already includes comprehensive indexes for all frequently queried fields:

### Users Table
| Index | Purpose |
|-------|---------|
| `phone` (unique) | Login lookups |
| `role` | Admin queries |

### Posts Table
| Index | Purpose |
|-------|---------|
| `authorId` | Author's posts |
| `category` | Category filter |
| `isPinned, publishedAt` | Feed sorting (pinned first) |
| `publishedAt` | Chronological feed |
| `createdAt` | Admin queries |

### Comments Table
| Index | Purpose |
|-------|---------|
| `postId` | Post's comments |
| `userId` | User's comments |
| `createdAt` | Chronological sorting |

### Notifications Table
| Index | Purpose |
|-------|---------|
| `userId, read` | Unread notifications |
| `userId, createdAt` | User's notification feed |
| `createdAt` | Cleanup queries |

### Other Tables
- **RefreshToken**: `userId`, `expiresAt`
- **VerificationCode**: `phone, used, expiresAt`, `userId`
- **PostMedia**: `postId`
- **PostLike**: `userId`, `postId` (+ unique constraint)
- **CommentLike**: `userId`, `commentId` (+ unique constraint)
- **TouristicPlace**: `category`, `createdAt`

## Index Verification

Run this SQL to verify indexes exist (SQLite):
```sql
SELECT name, sql FROM sqlite_master WHERE type='index';
```

## Performance Notes

1. **SQLite auto-indexes**: Primary keys and UNIQUE constraints
2. **Composite indexes**: Used for common query patterns (e.g., `isPinned + publishedAt`)
3. **Cascade deletes**: Handled at database level for referential integrity

## Future Considerations

When migrating to PostgreSQL for production:
- Add `GIN` indexes for full-text search on `title` and `content`
- Consider `BRIN` indexes for time-series data
- Add `pg_trgm` extension for fuzzy search
