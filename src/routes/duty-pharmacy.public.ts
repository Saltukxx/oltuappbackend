/**
 * Public Nöbetçi Eczane Route
 *
 * NO AUTHENTICATION REQUIRED
 * Oltu ilçesi günlük nöbetçi eczane bilgisi (Erzurum Eczacı Odası'ndan scrape).
 */
import { Router, Request, Response, NextFunction } from 'express';
import { getDutyPharmacies } from '../services/duty-pharmacy.service.js';

export const dutyPharmacyPublicRouter = Router();

/**
 * GET /duty-pharmacy
 * Oltu için bugünkü nöbetçi eczaneler.
 */
dutyPharmacyPublicRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
    try {
        const result = await getDutyPharmacies();
        res.json(result);
    } catch (error) {
        next(error);
    }
});
