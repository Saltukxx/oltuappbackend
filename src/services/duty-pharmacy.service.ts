/**
 * Nöbetçi Eczane Servisi
 *
 * Erzurum Eczacı Odası sayfasını (tüm ilçeler tek sayfada) çekip
 * Oltu ilçesindeki nöbetçi eczane(leri) ayıklar ve cache'ler.
 *
 * Kaynak resmi bir API sunmadığı için HTML scrape edilir; sayfa yapısı
 * değişirse parser güncellenmelidir.
 */
import { appCache } from '../lib/cache.js';

const SOURCE_URL = 'https://www.erzurumeo.org.tr/nobetci-eczaneler/25';
const TARGET_DISTRICT = 'OLTU';
const CACHE_KEY = 'duty-pharmacy:oltu';
const CACHE_TTL_SECONDS = 60 * 60; // 1 saat
const FETCH_TIMEOUT_MS = 8000;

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
    date: string; // YYYY-MM-DD (sunucu yerel)
    pharmacies: DutyPharmacy[];
}

function stripTags(html: string): string {
    return html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * HTML'den tüm nöbetçi eczane kartlarını ayrıştırır.
 * Kart yapısı:
 *   <h4 class="tred"><strong>AD ECZANESİ</strong> - İLÇE</h4>
 *   <p> <i fa-home>...</i> ADRES <br> <i fa-phone>...</i> <a href="tel:...">...</a>
 *       <i fa-map-marker>...</i> <a href="...maps?q=lat,lng">...</a> </p>
 */
function parsePharmacies(html: string): DutyPharmacy[] {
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

async function scrapeDutyPharmacies(): Promise<DutyPharmacyResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    const date = new Date().toISOString().slice(0, 10);

    try {
        const response = await fetch(SOURCE_URL, {
            signal: controller.signal,
            headers: {
                'User-Agent':
                    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Safari/605.1.15',
                Accept: 'text/html',
            },
        });

        if (!response.ok) {
            throw new Error(`Kaynak ${response.status} döndü`);
        }

        const html = await response.text();
        const all = parsePharmacies(html);
        const pharmacies = all.filter(
            (p) => p.district.toLocaleUpperCase('tr-TR') === TARGET_DISTRICT
        );

        return { district: 'Oltu', date, pharmacies };
    } catch (error) {
        console.error('[DutyPharmacy] Scrape başarısız:', error);
        // Boş sonuç → uygulamada kart gizlenir.
        return { district: 'Oltu', date, pharmacies: [] };
    } finally {
        clearTimeout(timeout);
    }
}

/**
 * Sayfayı yeniden scrape edip cache'i tazeler.
 * Sadece başarılı (dolu) sonucu cache'ler; boş sonuçta bir sonraki istek
 * yeniden dener (geçici scrape hatasında 1 saat gizli kalmasın).
 * Arka plan ısıtma job'u tarafından da kullanılır.
 */
export async function refreshDutyPharmacies(): Promise<DutyPharmacyResult> {
    const result = await scrapeDutyPharmacies();
    if (result.pharmacies.length > 0) {
        appCache.set(CACHE_KEY, result, CACHE_TTL_SECONDS);
    }
    return result;
}

export async function getDutyPharmacies(): Promise<DutyPharmacyResult> {
    const cached = appCache.get<DutyPharmacyResult>(CACHE_KEY);
    if (cached) {
        return cached;
    }
    return refreshDutyPharmacies();
}
