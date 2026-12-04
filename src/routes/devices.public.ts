/**
 * Public device registration routes (no auth)
 */
import { Router, Request, Response, NextFunction } from 'express';
import { validate } from '../middleware/validate.js';
import {
    registerDeviceSchema,
    unregisterDeviceSchema,
} from '../validators/device.validator.js';
import {
    registerPushDevice,
    unregisterPushDevice,
} from '../services/push-devices.service.js';

export const devicesPublicRouter = Router();

devicesPublicRouter.post(
    '/register',
    validate(registerDeviceSchema),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { token, platform } = req.body as { token: string; platform: string };
            await registerPushDevice(token.toLowerCase(), platform);
            res.json({ success: true });
        } catch (error) {
            next(error);
        }
    }
);

devicesPublicRouter.post(
    '/unregister',
    validate(unregisterDeviceSchema),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { token } = req.body as { token: string };
            await unregisterPushDevice(token.toLowerCase());
            res.json({ success: true });
        } catch (error) {
            next(error);
        }
    }
);
