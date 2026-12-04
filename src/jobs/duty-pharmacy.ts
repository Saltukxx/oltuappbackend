/**
 * Nöbetçi Eczane Cache Isıtma Job'u
 *
 * Sunucu açılışında ve periyodik olarak Erzurum Eczacı Odası sayfasını
 * scrape edip cache'i sıcak tutar; böylece ilk kullanıcı isteği yavaş
 * scrape'i beklemez, anında cache'ten cevap alır.
 *
 * Yenileme aralığı cache TTL'inden (1 saat) kısa tutulur ki cache hiç soğumasın.
 */
import { refreshDutyPharmacies } from '../services/duty-pharmacy.service.js';

const WARM_DELAY_MS = 3000; // açılıştan sonra
const REFRESH_INTERVAL_MS = 55 * 60 * 1000; // 55 dk (TTL 60 dk'dan kısa)

async function warmCache(): Promise<void> {
    try {
        const result = await refreshDutyPharmacies();
        console.log(`[DutyPharmacy] Cache ısıtıldı: ${result.pharmacies.length} eczane`);
    } catch (error) {
        console.error('[DutyPharmacy] Cache ısıtma başarısız:', error);
    }
}

export function startDutyPharmacyJob(): void {
    setTimeout(warmCache, WARM_DELAY_MS);
    setInterval(warmCache, REFRESH_INTERVAL_MS);
    console.log('[DutyPharmacy] Arka plan yenileme zamanlandı (her 55 dk)');
}

export default { startDutyPharmacyJob };
