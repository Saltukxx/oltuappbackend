/**
 * Public Nöbetçi Eczane Route (no authentication)
 */
import { Router, Request, Response, NextFunction } from 'express';
import { getDutyPharmacies } from '../services/duty-pharmacy.service.js';

export const dutyPharmacyPublicRouter = Router();

/**
 * GET /duty-pharmacy — Oltu için güncel nöbetçi eczaneler (+ status, fetchedAt, isStale).
 */
dutyPharmacyPublicRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
    try {
        res.json(await getDutyPharmacies());
    } catch (error) {
        next(error);
    }
});
