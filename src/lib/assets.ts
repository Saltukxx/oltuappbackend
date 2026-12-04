/**
 * Public asset URLs.
 *
 * Our own uploads are stored as relative paths ("/uploads/posts/x.jpg") so that a
 * domain move does not break stored rows. Responses turn them into absolute URLs
 * with PUBLIC_ASSET_BASE_URL (e.g. https://gbsoftt.com/oltu-ios-api), because the
 * iOS app only accepts absolute URLs. External https URLs are passed through.
 */
export const UPLOADS_PREFIX = '/uploads/';

export function getAssetBaseUrl(): string {
    return (process.env.PUBLIC_ASSET_BASE_URL || '').trim().replace(/\/+$/, '');
}

export function isUploadPath(value: string): boolean {
    return value.startsWith(UPLOADS_PREFIX) && !value.includes('..');
}

/** Stored value → URL sent to clients. */
export function publicAssetUrl(value: string): string;
export function publicAssetUrl(value: string | null): string | null;
export function publicAssetUrl(value: string | null): string | null {
    if (value === null) return null;
    if (value === '') return '';
    if (isUploadPath(value)) {
        const base = getAssetBaseUrl();
        return base ? `${base}${value}` : value;
    }
    return value;
}

/**
 * URL received from the admin client → value to store. URLs pointing at our own
 * uploads (with the current base) are stored relative.
 */
export function toStoredAssetUrl(value: string): string;
export function toStoredAssetUrl(value: string | null | undefined): string | null;
export function toStoredAssetUrl(value: string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    const base = getAssetBaseUrl();
    if (base && trimmed.startsWith(`${base}${UPLOADS_PREFIX}`)) {
        return trimmed.slice(base.length);
    }
    return trimmed;
}

/** Share link for a post, or null when PUBLIC_SHARE_BASE_URL is not configured. */
export function postShareUrl(postId: number): string | null {
    const raw = (process.env.PUBLIC_SHARE_BASE_URL || '').trim();
    if (!raw) return null;
    if (raw.includes('{id}')) return raw.replace('{id}', String(postId));
    return `${raw.replace(/\/+$/, '')}/${postId}`;
}
