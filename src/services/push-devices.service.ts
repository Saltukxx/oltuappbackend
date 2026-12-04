/**
 * Push device registration helpers
 */
import prisma from '../lib/prisma.js';

export async function registerPushDevice(token: string, platform: string = 'ios') {
    return prisma.pushDevice.upsert({
        where: { token },
        create: { token, platform, enabled: true },
        update: { platform, enabled: true },
    });
}

export async function unregisterPushDevice(token: string) {
    return prisma.pushDevice.updateMany({
        where: { token },
        data: { enabled: false },
    });
}

export async function listEnabledPushTokens(): Promise<string[]> {
    const devices = await prisma.pushDevice.findMany({
        where: { enabled: true },
        select: { token: true },
    });
    return devices.map((d) => d.token);
}

export async function removeInvalidPushTokens(tokens: string[]): Promise<void> {
    if (tokens.length === 0) return;
    await prisma.pushDevice.deleteMany({
        where: { token: { in: tokens } },
    });
}
