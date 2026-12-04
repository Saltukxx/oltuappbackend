/**
 * GET /v1/contact — municipal contact info from configuration (see services/contact.service.ts).
 */
import { Router, Request, Response } from 'express';
import { getContactInfo } from '../services/contact.service.js';

export const contactPublicRouter = Router();

contactPublicRouter.get('/', (_req: Request, res: Response) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.json(getContactInfo());
});
