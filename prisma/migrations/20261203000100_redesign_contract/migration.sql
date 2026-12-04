-- iOS redesign contract: event, validity, citation, media caption/alt text,
-- structured opening hours and a Turkish-folded search column.
-- Additive only: every new column is nullable or has a default.

-- AlterTable
ALTER TABLE "posts" ADD COLUMN     "affectedAreas" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "allDay" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eventEndsAt" TIMESTAMP(3),
ADD COLUMN     "eventStartsAt" TIMESTAMP(3),
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "locationAddress" TEXT,
ADD COLUMN     "locationName" TEXT,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "searchText" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sourceName" TEXT,
ADD COLUMN     "sourceUrl" TEXT,
ADD COLUMN     "validFrom" TIMESTAMP(3),
ADD COLUMN     "validUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "post_media" ADD COLUMN     "altText" TEXT,
ADD COLUMN     "caption" TEXT;

-- AlterTable
ALTER TABLE "touristic_places" ADD COLUMN     "openingHours" JSONB;

-- CreateIndex
CREATE INDEX "posts_validUntil_idx" ON "posts"("validUntil");

-- CreateIndex
CREATE INDEX "posts_eventStartsAt_idx" ON "posts"("eventStartsAt");

-- Backfill searchText for existing rows. Mirrors foldTurkish() in src/lib/turkish.ts:
-- Turkish upper→lower first (I→ı, İ→i), then lower(), then fold diacritics to ASCII.
UPDATE "posts" SET "searchText" = regexp_replace(
    translate(
        lower(translate("title" || ' ' || "content", 'İIÇĞÖŞÜÂÎÛ', 'iıçğöşüâîû')),
        'çğıöşüâîû',
        'cgiosuaiu'
    ),
    '\s+', ' ', 'g'
);

-- Store our own uploads as relative paths so a domain move does not break images.
-- Only URLs on the current API host are rewritten; external URLs are left alone.
UPDATE "post_media" SET "url" = regexp_replace("url", '^https?://gbsoftt\.com/oltu-ios-api(/uploads/.*)$', '\1')
    WHERE "url" ~ '^https?://gbsoftt\.com/oltu-ios-api/uploads/';
UPDATE "post_media" SET "thumbnailUrl" = regexp_replace("thumbnailUrl", '^https?://gbsoftt\.com/oltu-ios-api(/uploads/.*)$', '\1')
    WHERE "thumbnailUrl" ~ '^https?://gbsoftt\.com/oltu-ios-api/uploads/';
UPDATE "touristic_places" SET "imageUrl" = regexp_replace("imageUrl", '^https?://gbsoftt\.com/oltu-ios-api(/uploads/.*)$', '\1')
    WHERE "imageUrl" ~ '^https?://gbsoftt\.com/oltu-ios-api/uploads/';
UPDATE "touristic_places" SET "gallery" = replace("gallery", 'https://gbsoftt.com/oltu-ios-api/uploads/', '/uploads/')
    WHERE "gallery" LIKE '%https://gbsoftt.com/oltu-ios-api/uploads/%';
