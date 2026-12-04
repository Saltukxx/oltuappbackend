/**
 * Nöbetçi Eczane Servisi
 *
 * Erzurum Eczacı Odası sayfasını (tüm ilçeler tek sayfada) çekip Oltu ilçesindeki
 * nöbetçi eczane(leri) ayıklar. Kaynak resmi bir API sunmadığı için HTML scrape
 * edilir; sayfa yapısı değişirse parser güncellenmelidir.
 *
 * Yanıt, "kaynak çalışmıyor" ile "nöbetçi yok" durumlarını ayırır:
 *   status "ok"          → en az bir Oltu eczanesi bulundu
 *   status "none"        → sayfa okundu ve ayrıştırıldı ama Oltu için kayıt yok
 *   status "unavailable" → kaynak okunamadı / sayfa yapısı tanınmadı ve elde
 *                          kullanılabilir son başarılı sonuç yok
 * Yenileme başarısız olduğunda son başarılı sonuç (en fazla STALE_MAX_AGE) isStale=true
 * ile servis edilir. `date` Europe/Istanbul takvim günüdür.
 */
import { istanbulDate } from '../lib/time.js';

export const SOURCE_NAME = 'Erzurum Eczacı Odası';
const DEFAULT_SOURCE_URL = 'https://www.erzurumeo.org.tr/nobetci-eczaneler/25';
const TARGET_DISTRICT = 'OLTU';
const FRESH_TTL_MS = 30 * 60 * 1000; // a good result is reused for 30 min
const NONE_TTL_MS = 10 * 60 * 1000; // "none on duty" is re-checked sooner
const FAILURE_COOLDOWN_MS = 60 * 1000; // after a failure, do not hammer the source
const STALE_MAX_AGE_MS = 12 * 60 * 60 * 1000; // never serve older than this
const FETCH_TIMEOUT_MS = 8000;

export type DutyPharmacyStatus = 'ok' | 'none' | 'unavailable';

export interface DutyPharmacy {
    name: string;
    district: string;
    address: string;
    phone: string | null;
    latitude: number | null;
    longitude: number | null;
}

export interface DutyPharmacyResult {
    district: string;
    /** YYYY-MM-DD in Europe/Istanbul of the moment the data was fetched. */
    date: string;
    pharmacies: DutyPharmacy[];
    status: DutyPharmacyStatus;
    /** When the data was fetched from the source (ISO-8601 UTC), null if never. */
    fetchedAt: string | null;
    /** True when a refresh failed and an older successful result is served. */
    isStale: boolean;
    sourceName: string;
    sourceUrl: string;
}

function sourceUrl(): string {
    return process.env.DUTY_PHARMACY_SOURCE_URL || DEFAULT_SOURCE_URL;
}

const NAMED_ENTITIES: Record<string, string> = {
    amp: '&',
    nbsp: ' ',
    quot: '"',
    apos: "'",
    lt: '<',
    gt: '>',
    Ccedil: 'Ç', ccedil: 'ç',
    Ouml: 'Ö', ouml: 'ö',
    Uuml: 'Ü', uuml: 'ü',
};

function decodeEntities(text: string): string {
    return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
        if (entity[0] === '#') {
            const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
            return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
        }
        return NAMED_ENTITIES[entity] ?? whole;
    });
}

function stripTags(html: string): string {
    return decodeEntities(html.replace(/<[^>]*>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * HTML'den tüm nöbetçi eczane kartlarını ayrıştırır.
 *   <h4 class="tred"><strong>AD ECZANESİ</strong> - İLÇE</h4>
 *   <p> <i fa-home></i> ADRES <br> <a href="tel:...">  <a href="...maps?q=lat,lng"> </p> <hr
 */
export function parsePharmacies(html: string): DutyPharmacy[] {
    const cardRegex =
        /<h4[^>]*class="tred"[^>]*>\s*<strong>([\s\S]*?)<\/strong>\s*-\s*([\s\S]*?)<\/h4>([\s\S]*?)<hr/gi;
    const results: DutyPharmacy[] = [];

    let match: RegExpExecArray | null;
    while ((match = cardRegex.exec(html)) !== null) {
        const name = stripTags(match[1]);
        const district = stripTags(match[2]);
        const body = match[3];

        const addressMatch = body.match(/fa-home[^>]*><\/i>([\s\S]*?)<br/i);
        const address = addressMatch ? stripTags(addressMatch[1]) : '';

        const phoneMatch = body.match(/tel:([0-9+]+)/i);
        const phone = phoneMatch ? phoneMatch[1] : null;

        const coordMatch = body.match(/maps\?q=(-?[0-9.]+),(-?[0-9.]+)/i);
        const latitude = coordMatch ? parseFloat(coordMatch[1]) : null;
        const longitude = coordMatch ? parseFloat(coordMatch[2]) : null;

        if (name && district) {
            results.push({ name, district, address, phone, latitude, longitude });
        }
    }

    return results;
}

interface FetchOutcome {
    ok: boolean;
    pharmacies: DutyPharmacy[];
    fetchedAt: Date;
}

async function scrape(now: () => Date): Promise<FetchOutcome> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(sourceUrl(), {
            signal: controller.signal,
            headers: {
                'User-Agent': 'OltuBelediyesiMobilAPI/1.0 (+nobetci-eczane)',
                Accept: 'text/html',
            },
        });
        if (!response.ok) {
            throw new Error(`Kaynak ${response.status} döndü`);
        }
        const all = parsePharmacies(await response.text());
        if (all.length === 0) {
            // No cards at all (any district) → the page layout changed or the page is an error page.
            throw new Error('Sayfada hiç eczane kartı bulunamadı (sayfa yapısı değişmiş olabilir)');
        }
        const pharmacies = all.filter((p) => p.district.toLocaleUpperCase('tr-TR') === TARGET_DISTRICT);
        if (pharmacies.length === 0) {
            console.warn(`[DutyPharmacy] ${all.length} kart ayrıştırıldı ama Oltu için kayıt yok`);
        }
        return { ok: true, pharmacies, fetchedAt: now() };
    } catch (error) {
        console.error('[DutyPharmacy] Scrape başarısız:', error instanceof Error ? error.message : error);
        return { ok: false, pharmacies: [], fetchedAt: now() };
    } finally {
        clearTimeout(timeout);
    }
}

// ---- State ----
let lastGood: FetchOutcome | null = null;
let lastAttemptAt = 0;
let lastAttemptFailed = false;
let inFlight: Promise<void> | null = null;
let clock: () => Date = () => new Date();

/** Tests: replace the clock. */
export function setDutyPharmacyClock(fn: () => Date): void {
    clock = fn;
}

export function resetDutyPharmacyState(): void {
    lastGood = null;
    lastAttemptAt = 0;
    lastAttemptFailed = false;
    inFlight = null;
    clock = () => new Date();
}

function buildResult(): DutyPharmacyResult {
    const now = clock();
    const base = { district: 'Oltu', sourceName: SOURCE_NAME, sourceUrl: sourceUrl() };
    const usable = lastGood && now.getTime() - lastGood.fetchedAt.getTime() <= STALE_MAX_AGE_MS ? lastGood : null;
    if (!usable) {
        return {
            ...base,
            date: istanbulDate(now),
            pharmacies: [],
            status: 'unavailable',
            fetchedAt: lastGood ? lastGood.fetchedAt.toISOString() : null,
            isStale: false,
        };
    }
    return {
        ...base,
        date: istanbulDate(usable.fetchedAt),
        pharmacies: usable.pharmacies,
        status: usable.pharmacies.length > 0 ? 'ok' : 'none',
        fetchedAt: usable.fetchedAt.toISOString(),
        isStale: lastAttemptFailed,
    };
}

function needsRefresh(now: number): boolean {
    if (lastAttemptFailed && now - lastAttemptAt < FAILURE_COOLDOWN_MS) return false;
    if (!lastGood) return true;
    // A new Istanbul day always triggers a refresh.
    if (istanbulDate(lastGood.fetchedAt) !== istanbulDate(new Date(now))) return true;
    const ttl = lastGood.pharmacies.length > 0 ? FRESH_TTL_MS : NONE_TTL_MS;
    return now - lastGood.fetchedAt.getTime() >= ttl;
}

/** Scrapes now (de-duplicated: concurrent callers share one request). */
export async function refreshDutyPharmacies(): Promise<DutyPharmacyResult> {
    if (!inFlight) {
        inFlight = (async () => {
            const outcome = await scrape(clock);
            lastAttemptAt = outcome.fetchedAt.getTime();
            lastAttemptFailed = !outcome.ok;
            if (outcome.ok) lastGood = outcome;
        })().finally(() => {
            inFlight = null;
        });
    }
    await inFlight;
    return buildResult();
}

export async function getDutyPharmacies(): Promise<DutyPharmacyResult> {
    if (needsRefresh(clock().getTime())) {
        return refreshDutyPharmacies();
    }
    return buildResult();
}
