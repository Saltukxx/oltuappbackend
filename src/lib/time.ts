/**
 * Europe/Istanbul helpers. The server runs in UTC; anything a citizen reads as
 * "today" must be computed in Istanbul time (UTC+3, no DST since 2016).
 */
export const APP_TIME_ZONE = 'Europe/Istanbul';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/** YYYY-MM-DD of the given instant in Europe/Istanbul. */
export function istanbulDate(at: Date = new Date()): string {
    return dateFormatter.format(at);
}
