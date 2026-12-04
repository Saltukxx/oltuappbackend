-- Remove tables of features that were removed from the app (SMS/OTP login,
-- refresh tokens, likes, in-app notifications). No code reads or writes them.
-- `comments` is kept: GET /v1/posts/:id/comments is still called by shipped iOS builds.
-- A pg_dump taken before deploy (scripts/backup-oltu-ios.sh) keeps their last contents.

-- DropForeignKey
ALTER TABLE "verification_codes" DROP CONSTRAINT "verification_codes_userId_fkey";

-- DropForeignKey
ALTER TABLE "refresh_tokens" DROP CONSTRAINT "refresh_tokens_userId_fkey";

-- DropForeignKey
ALTER TABLE "post_likes" DROP CONSTRAINT "post_likes_userId_fkey";

-- DropForeignKey
ALTER TABLE "post_likes" DROP CONSTRAINT "post_likes_postId_fkey";

-- DropForeignKey
ALTER TABLE "comment_likes" DROP CONSTRAINT "comment_likes_userId_fkey";

-- DropForeignKey
ALTER TABLE "comment_likes" DROP CONSTRAINT "comment_likes_commentId_fkey";

-- DropForeignKey
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_userId_fkey";

-- DropTable
DROP TABLE "verification_codes";

-- DropTable
DROP TABLE "refresh_tokens";

-- DropTable
DROP TABLE "post_likes";

-- DropTable
DROP TABLE "comment_likes";

-- DropTable
DROP TABLE "notifications";
