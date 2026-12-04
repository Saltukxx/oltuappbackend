/**
 * Safe pagination parsing for query strings.
 */
export interface PaginationParams {
    page: number;
    limit: number;
}

export function parsePagination(query: Record<string, unknown>): PaginationParams {
    const rawPage = parseInt(String(query.page ?? ''), 10);
    const rawLimit = parseInt(String(query.limit ?? ''), 10);

    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(rawLimit, 1), 50)
        : 20;

    return { page, limit };
}
