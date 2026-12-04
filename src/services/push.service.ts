/**
 * APNs broadcast push for new posts
 */
import apn from '@parse/node-apn';
import fs from 'fs';
import { getCategoryName } from './posts.service.js';
import {
    listEnabledPushTokens,
    removeInvalidPushTokens,
} from './push-devices.service.js';

export interface NewPostPushPayload {
    postId: number;
    title: string;
    body: string;
    category: string;
}

let sandboxProvider: apn.Provider | null = null;
let productionProvider: apn.Provider | null = null;
let providersConfigured = false;

function truncate(text: string, maxLength: number): string {
    const trimmed = text.replace(/\s+/g, ' ').trim();
    if (trimmed.length <= maxLength) return trimmed;
    return `${trimmed.slice(0, maxLength - 1)}…`;
}

function isApnsConfigured(): boolean {
    const keyId = process.env.APNS_KEY_ID;
    const teamId = process.env.APNS_TEAM_ID;
    const keyPath = process.env.APNS_KEY_PATH;
    const bundleId = process.env.APNS_BUNDLE_ID;

    if (!keyId || !teamId || !keyPath || !bundleId) {
        return false;
    }

    if (!fs.existsSync(keyPath)) {
        console.warn(`[Push] APNs key not found at ${keyPath}`);
        return false;
    }

    return true;
}

function createProvider(production: boolean): apn.Provider | null {
    if (!isApnsConfigured()) {
        return null;
    }

    return new apn.Provider({
        token: {
            key: process.env.APNS_KEY_PATH!,
            keyId: process.env.APNS_KEY_ID!,
            teamId: process.env.APNS_TEAM_ID!,
        },
        production,
    });
}

function ensureProviders(): { sandbox: apn.Provider | null; production: apn.Provider | null } {
    if (!providersConfigured) {
        providersConfigured = true;
        if (!isApnsConfigured()) {
            console.warn('[Push] APNs not configured — push notifications disabled');
        } else {
            sandboxProvider = createProvider(false);
            productionProvider = createProvider(true);
        }
    }

    return { sandbox: sandboxProvider, production: productionProvider };
}

function buildNotification(payload: NewPostPushPayload): apn.Notification {
    const notification = new apn.Notification();
    notification.topic = process.env.APNS_BUNDLE_ID!;
    notification.pushType = 'alert';
    notification.priority = 10;
    notification.sound = 'default';
    notification.alert = {
        title: buildAlertTitle(payload.category),
        body: truncate(payload.title, 120),
    };
    notification.payload = {
        postId: payload.postId,
        category: payload.category,
    };
    return notification;
}

async function sendWithProvider(
    provider: apn.Provider,
    notification: apn.Notification,
    tokens: string[],
    label: string
): Promise<{ sent: string[]; invalid: string[] }> {
    const result = await provider.send(notification, tokens);
    const sent = result.sent.map((item) => item.device);
    const invalid: string[] = [];

    for (const failure of result.failed) {
        const reason = failure.response?.reason;
        if (
            reason === 'BadDeviceToken' ||
            reason === 'Unregistered' ||
            reason === 'DeviceTokenNotForTopic'
        ) {
            invalid.push(failure.device);
        }
        console.warn(`[Push:${label}] Send failed:`, failure.device, reason);
    }

    return { sent, invalid };
}

function buildAlertTitle(category: string): string {
    const name = getCategoryName(category);
    return `Yeni ${name}`;
}

export async function sendNewPostPush(payload: NewPostPushPayload): Promise<void> {
    const { sandbox, production } = ensureProviders();
    if (!sandbox && !production) {
        return;
    }

    const tokens = await listEnabledPushTokens();
    if (tokens.length === 0) {
        console.log('[Push] No registered devices — skipping push');
        return;
    }

    const notification = buildNotification(payload);
    const delivered = new Set<string>();
    const invalidByEnv: string[][] = [];

    if (sandbox) {
        const result = await sendWithProvider(sandbox, notification, tokens, 'sandbox');
        result.sent.forEach((token) => delivered.add(token));
        invalidByEnv.push(result.invalid);
    }

    if (production) {
        const result = await sendWithProvider(production, notification, tokens, 'production');
        result.sent.forEach((token) => delivered.add(token));
        invalidByEnv.push(result.invalid);
    }

    const invalidTokens = invalidByEnv.length > 0
        ? invalidByEnv.reduce((acc, list) => acc.filter((token) => list.includes(token)))
        : [];

    if (invalidTokens.length > 0) {
        await removeInvalidPushTokens(invalidTokens);
    }

    console.log(
        `[Push] Sent new post ${payload.postId}: ${delivered.size} ok, ${invalidTokens.length} invalid removed`
    );
}

export function shutdownPushProvider(): void {
    if (sandboxProvider) {
        sandboxProvider.shutdown();
        sandboxProvider = null;
    }
    if (productionProvider) {
        productionProvider.shutdown();
        productionProvider = null;
    }
    providersConfigured = false;
}
