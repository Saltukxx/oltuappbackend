/**
 * Turkish-aware text folding for search.
 *
 * Postgres ILIKE with the default collation lower-cases "I" to "i" (not "ı") and
 * does not know "İ", so "YIL" never matched "yıl". We store a folded copy of each
 * post (posts.searchText) and fold the query the same way:
 *   1. Turkish lower-casing (I→ı, İ→i),
 *   2. diacritics folded to ASCII (ç→c, ğ→g, ı→i, ö→o, ş→s, ü→u, â/î/û),
 *   3. whitespace collapsed.
 * So "YIL", "yıl", "Yil" and "yil" all match, and "celebi" matches "Çelebi".
 *
 * Keep in sync with the backfill in prisma/migrations/20261203000100_redesign_contract.
 */
const FOLD_MAP: Record<string, string> = {
    ç: 'c',
    ğ: 'g',
    ı: 'i',
    ö: 'o',
    ş: 's',
    ü: 'u',
    â: 'a',
    î: 'i',
    û: 'u',
};

export function foldTurkish(input: string): string {
    return input
        .toLocaleLowerCase('tr-TR')
        // tr-TR lower-casing of "İ" can leave a combining dot (U+0307) in some ICU builds.
        .replace(/̇/g, '')
        .replace(/[çğıöşüâîû]/g, (ch) => FOLD_MAP[ch] ?? ch)
        .replace(/\s+/g, ' ')
        .trim();
}

export function buildSearchText(title: string, content: string): string {
    return foldTurkish(`${title} ${content}`);
}
