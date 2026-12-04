/**
 * Nöbetçi eczane yenileme job'u: açılışta ve periyodik olarak kaynağı okuyup
 * sonucu sıcak tutar, böylece kullanıcı isteği yavaş scrape'i beklemez.
 */
import { refreshDutyPharmacies } from '../services/duty-pharmacy.service.js';

const WARM_DELAY_MS = 3000;
const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

async function warm(): Promise<void> {
    try {
        const result = await refreshDutyPharmacies();
        console.log(`[DutyPharmacy] Yenilendi: status=${result.status} eczane=${result.pharmacies.length} stale=${result.isStale}`);
    } catch (error) {
        console.error('[DutyPharmacy] Yenileme başarısız:', error);
    }
}

/** Returns a stop function (used by graceful shutdown). */
export function startDutyPharmacyJob(): () => void {
    const first = setTimeout(warm, WARM_DELAY_MS);
    const interval = setInterval(warm, REFRESH_INTERVAL_MS);
    console.log('[DutyPharmacy] Arka plan yenileme zamanlandı (her 15 dk)');
    return () => {
        clearTimeout(first);
        clearInterval(interval);
    };
}
