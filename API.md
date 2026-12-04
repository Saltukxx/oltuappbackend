# Oltu Belediyesi Mobile API

Base URL (production): `https://gbsoftt.com/oltu-ios-api/v1`
Local: `http://localhost:3001/v1`

- JSON everywhere, UTF-8. Timestamps are ISO-8601 UTC with milliseconds (`2026-12-24T16:00:00.000Z`).
- Calendar dates citizens read as "today" are computed in **Europe/Istanbul**.
- **Compatibility rule:** fields are only ever added. Every field added for the iOS
  redesign is optional/nullable; existing app builds ignore them.
- Errors: `{ "error": true, "message": "…", "code": "…" }` (validation errors add
  `errors: [{ field, message }]`). Status codes: 400 validation, 401 auth, 403 role,
  404, 413 too large, 415 unsupported upload, 429 rate limited, 5xx.

## Rate limits (per client IP, 15-minute window)

| Scope | Default | Env |
|---|---|---|
| Public `GET /v1/*` | 2000 | `RATE_LIMIT_PUBLIC_READ` |
| `POST /v1/devices/*` | 300 | `RATE_LIMIT_PUBLIC_WRITE` |
| `/v1/admin/*` | 600 | `RATE_LIMIT_ADMIN` |
| Failed `POST /v1/admin-auth/login` per IP | 5 | `RATE_LIMIT_LOGIN_PER_IP` |
| Failed logins, all IPs together | 50 | `RATE_LIMIT_LOGIN_GLOBAL` |

Public budgets are large on purpose: many phones share one carrier-NAT address. nginx
`limit_req` is the first line of defence. The client IP comes from `X-Forwarded-For`
only when the connection comes from a trusted proxy address (`TRUST_PROXY`), never by hop count.
`RateLimit-*` response headers are sent.

---

## Public endpoints (no auth)

### `GET /health`
`{ "status": "ok", "timestamp": "…" }` (outside `/v1`). `GET /health/detailed` adds a DB check (503 when down).

### `GET /v1/posts`
Query: `page` (≥1, default 1), `limit` (1–50, default 20), `category`
(`duyuru|etkinlik|kesinti|acil|haber|proje|cevre|all`), `search` (≤100 chars).

Order: pinned first, then `publishedAt` desc, then `id` desc (stable pages).

Search is Turkish-aware: case and diacritics are folded (`YIL` = `yıl` = `yil`,
`ÇELEBİ` = `celebi`); every word must match title or content.

```json
{
  "data": [PostSummary],
  "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}
```

**PostSummary**

| Field | Type | Notes |
|---|---|---|
| `id` | int | |
| `title` | string | |
| `content` | string | full text (kept for older builds; prefer `excerpt` in lists) |
| `excerpt` | string | **new** ≤200 chars, whitespace collapsed, ends with `…` when cut |
| `category` | string | see above |
| `categoryName` | string | **new in lists** display name (`Çevre`, …) |
| `isPinned`, `isImportant` | bool | |
| `viewCount` | int | counted once per client per 6 h, only for existing posts |
| `commentCount` | int | always 0 today (comments are read-only, no write path) |
| `media` | [Media] | see below |
| `author` | string | |
| `publishedAt` | ISO | |
| `updatedAt` | ISO | **new** |
| `shareUrl` | string\|null | **new** public web link; null unless `PUBLIC_SHARE_BASE_URL` is set |
| `eventStartsAt`, `eventEndsAt` | ISO\|null | **new** event time (UTC). Required for `etkinlik` posts created/edited from now on |
| `allDay` | bool | **new** default false; when true the start is the Istanbul day |
| `locationName`, `locationAddress` | string\|null | **new** |
| `latitude`, `longitude` | number\|null | **new** (always both or neither) |
| `validFrom`, `validUntil` | ISO\|null | **new** validity window, used for `kesinti` / `acil` |
| `affectedAreas` | [string] | **new** default `[]` (neighbourhoods/streets) |
| `sourceName`, `sourceUrl` | string\|null | **new** public citation |

**Media**

| Field | Type | Notes |
|---|---|---|
| `id` | int | |
| `type` | `image`\|`video` | |
| `url` | string | absolute URL (own uploads are prefixed with `PUBLIC_ASSET_BASE_URL`) |
| `thumbnailUrl` | string\|null | |
| `width`, `height`, `duration` | int\|null | now also in lists |
| `caption` | string\|null | **new** |
| `altText` | string\|null | **new** for VoiceOver |

### `GET /v1/posts/:id`
PostDetail = every PostSummary field plus `createdAt`. 404 `POST_NOT_FOUND`.

### `GET /v1/posts/categories`
`[{ "id": "duyuru", "name": "Duyuru", "count": 3 }]`

### `GET /v1/posts/:id/comments`
`{ data: [{ id, content, userName, createdAt }], pagination }`. Kept for shipped app
builds; there is no way to write comments, so `data` is empty.

### `GET /v1/haberler`, `GET /v1/haberler/:id`
Same as posts, restricted to `category = haber` (`search`, `page`, `limit`). 404 `NEWS_NOT_FOUND`.

### `GET /v1/places?category=` / `GET /v1/places/:id`
Bare array / object. `category`: `tarihi|dogal|kultural|dini|all`.

| Field | Type | Notes |
|---|---|---|
| `id`, `name`, `shortDescription`, `description`, `category` | | |
| `imageUrl` | string | absolute or `""` |
| `gallery` | [string] | absolute URLs |
| `location` | `{ latitude?, longitude?, address? }` | |
| `visitingHours` | string\|null | free text (older builds parse `HH:MM-HH:MM`) |
| `openingHours` | object\|null | **new**, structured, see below |
| `entranceFee` | string\|null | |
| `tips` | [string] | |
| `createdAt`, `updatedAt` | ISO | |

**openingHours** (all times are Europe/Istanbul wall-clock):

```json
{
  "timezone": "Europe/Istanbul",
  "weekly": {
    "mon": [{ "open": "09:00", "close": "17:00" }],
    "sat": [{ "open": "10:00", "close": "12:00" }, { "open": "13:00", "close": "16:00" }]
  },
  "seasons": [
    { "name": "Yaz", "from": "06-01", "to": "09-30", "weekly": { "mon": [{ "open": "08:00", "close": "20:00" }] } }
  ],
  "alwaysOpen": false,
  "notes": "Bayramlarda kapalı"
}
```
Weekday keys `mon…sun`; a missing day inside `weekly` means closed; `weekly` missing
means unknown. `seasons` override `weekly` between `from` and `to` (MM-DD, inclusive,
may wrap the year end). `close` may be `24:00`.

### `GET /v1/duty-pharmacy`
```json
{
  "district": "Oltu",
  "date": "2026-12-03",
  "pharmacies": [{ "name": "…", "district": "OLTU", "address": "…", "phone": "0442…", "latitude": 40.5, "longitude": 41.9 }],
  "status": "ok",
  "fetchedAt": "2026-12-02T22:30:00.000Z",
  "isStale": false,
  "sourceName": "Erzurum Eczacı Odası",
  "sourceUrl": "https://www.erzurumeo.org.tr/nobetci-eczaneler/25"
}
```
- `date`: Europe/Istanbul calendar day of `fetchedAt`.
- `status`: `ok` (≥1 pharmacy) · `none` (source read fine, no Oltu entry) ·
  `unavailable` (source down or page not recognised, nothing usable cached).
- `isStale`: the last refresh failed and an older successful result (≤12 h) is served.
- `fetchedAt`: null when the source was never read successfully.
The source is refreshed every 15 min and on the first request of a new Istanbul day.

### `GET /v1/contact`
Municipal contact info from server configuration (`config/contact.json` or `CONTACT_JSON`).
Nothing is invented: when not configured (or the file is invalid) the response is
`{ "configured": false }`.

When configured, every field is optional:
```json
{
  "configured": true,
  "name": "…", "switchboard": "…", "whatsapp": "…", "callCenter": "…",
  "email": "…", "kepAddress": "…", "website": "https://…", "address": "…",
  "latitude": 40.5, "longitude": 41.9,
  "workingHours": { "timezone": "Europe/Istanbul", "weekdays": { "open": "08:00", "close": "17:00" }, "saturday": null, "sunday": null, "notes": "…" },
  "departments": [{ "name": "…", "phone": "…", "email": "…", "note": "…" }],
  "emergency": [{ "name": "…", "phone": "…" }],
  "social": { "instagram": "https://…", "x": "https://…", "facebook": "https://…", "youtube": "https://…" },
  "updatedAt": "…"
}
```
`Cache-Control: public, max-age=300`. The file is re-read when it changes.

### `POST /v1/devices/register` · `POST /v1/devices/unregister`
Body `{ "token": "<APNs hex, 32–200>", "platform": "ios" }` → `{ "success": true }`.

---

## Admin (debug builds of the app only)

All `/v1/admin/*` routes require `Authorization: Bearer <token>` of an `admin` or
`moderator` user (401 without/invalid token, 403 for other roles). DELETE requires `admin`.

### `POST /v1/admin-auth/login`
`{ "password": "…" }` → `{ success, token (24 h, HS256), user: { id, name, role } }`.
### `GET /v1/admin-auth/verify`
→ `{ valid: true, user }` or 401 `{ valid: false, message, code }`.

### Posts
- `GET /v1/admin/posts?page&limit&category` → `{ data: [{ id, title, content, category, isPinned, isImportant, viewCount, commentCount, likeCount (always 0), media, author, publishedAt, createdAt, updatedAt }], pagination }`
- `GET /v1/admin/posts/:id` → the post row with all fields and `media`.
- `POST /v1/admin/posts` → 201, sends a push to all registered devices.
- `PATCH /v1/admin/posts/:id` → 200. Only keys present are changed; `null` clears a
  new optional field; `media` (when present) replaces all media atomically.
- `DELETE /v1/admin/posts/:id` → 204.

Create/update body:

| Field | Rule |
|---|---|
| `title` | 5–200 chars (required on create) |
| `content` | 10–5000 chars (required on create) |
| `category` | enum (required on create) |
| `isPinned`, `isImportant` | bool |
| `media[]` | ≤20 × `{ type?: image\|video, url, thumbnailUrl?, width?, height?, duration?, caption? ≤500, altText? ≤500 }`; `url` must be http(s) or `/uploads/…` |
| `eventStartsAt`, `eventEndsAt` | ISO-8601 **with offset** (`…+03:00` or `Z`); start **required when category is `etkinlik`**; end ≥ start |
| `allDay` | bool |
| `locationName` ≤200, `locationAddress` ≤500 | |
| `latitude` −90…90, `longitude` −180…180 | both or neither |
| `validFrom`, `validUntil` | ISO with offset; until ≥ from |
| `affectedAreas` | ≤50 strings, each ≤200 |
| `sourceName` ≤200, `sourceUrl` http(s) | |

The rules are checked on the merged values on PATCH (e.g. switching a post to
`etkinlik` without a start time is a 400).

### Places
`GET/POST /v1/admin/places`, `GET/PATCH/DELETE /v1/admin/places/:id`. Responses use the
public place shape. Body: `name`, `description`, `category`, `shortDescription`,
`imageUrl`, `gallery` (array of URLs, or the JSON string older builds send),
`location {latitude, longitude, address}`, `visitingHours`, `openingHours` (see above,
`null` clears), `entranceFee`, `tips`.

### Uploads
`POST /v1/admin/uploads` — `multipart/form-data`, field `file`, ≤10 MB (nginx allows 12 MB).
The real type is detected from the file's magic bytes (JPEG, PNG, WebP, HEIC/HEIF); the
client's Content-Type is ignored. Others → 415 `UNSUPPORTED_MEDIA_TYPE`; too big → 413.
→ 201 `{ success, type: "image", mimeType, url, path }`. `path` is the stored relative
`/uploads/posts/<name>`; `url` is absolute when `PUBLIC_ASSET_BASE_URL` is set.
Uploaded URLs on our own host are stored relative, so a domain change does not break images.
