/**
 * Background Cleanup Jobs
 *
 * Scheduled tasks to maintain database health and prevent bloat
 * Run these jobs on a schedule using cron or a task scheduler
 */
import prisma from '../lib/prisma.js';

/**
 * Clean up expired verification codes
 * Should run: Daily at midnight
 */
export async function cleanupExpiredVerificationCodes(): Promise<number> {
    try {
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

        const result = await prisma.verificationCode.deleteMany({
            where: {
                OR: [
                    // Delete used codes older than 24 hours
                    {
                        used: true,
                        createdAt: { lt: oneDayAgo },
                    },
                    // Delete expired codes
                    {
                        expiresAt: { lt: new Date() },
                    },
                ],
            },
        });

        console.log(`[Cleanup] Deleted ${result.count} expired verification codes`);
        return result.count;
    } catch (error) {
        console.error('[Cleanup] Failed to cleanup verification codes:', error);
        return 0;
    }
}

/**
 * Clean up expired refresh tokens
 * Should run: Daily at midnight
 */
export async function cleanupExpiredRefreshTokens(): Promise<number> {
    try {
        const result = await prisma.refreshToken.deleteMany({
            where: {
                expiresAt: { lt: new Date() },
            },
        });

        console.log(`[Cleanup] Deleted ${result.count} expired refresh tokens`);
        return result.count;
    } catch (error) {
        console.error('[Cleanup] Failed to cleanup refresh tokens:', error);
        return 0;
    }
}

/**
 * Clean up old read notifications (older than 30 days)
 * Should run: Weekly
 */
export async function cleanupOldNotifications(): Promise<number> {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const result = await prisma.notification.deleteMany({
            where: {
                read: true,
                createdAt: { lt: thirtyDaysAgo },
            },
        });

        console.log(`[Cleanup] Deleted ${result.count} old read notifications`);
        return result.count;
    } catch (error) {
        console.error('[Cleanup] Failed to cleanup old notifications:', error);
        return 0;
    }
}

/**
 * Run all cleanup tasks
 * Call this from a cron job or task scheduler
 */
export async function runAllCleanupTasks(): Promise<void> {
    console.log('[Cleanup] Starting scheduled cleanup tasks...');

    const startTime = Date.now();

    await Promise.all([
        cleanupExpiredVerificationCodes(),
        cleanupExpiredRefreshTokens(),
        cleanupOldNotifications(),
    ]);

    const duration = Date.now() - startTime;
    console.log(`[Cleanup] All cleanup tasks completed in ${duration}ms`);
}

/**
 * Get database statistics for monitoring
 */
export async function getDatabaseStats() {
    try {
        const [
            totalUsers,
            activeUsers,
            totalPosts,
            totalComments,
            totalNotifications,
            unreadNotifications,
            pendingVerifications,
            activeRefreshTokens,
        ] = await Promise.all([
            prisma.user.count(),
            prisma.user.count({ where: { isActive: true } }),
            prisma.post.count(),
            prisma.comment.count(),
            prisma.notification.count(),
            prisma.notification.count({ where: { read: false } }),
            prisma.verificationCode.count({ where: { used: false, expiresAt: { gt: new Date() } } }),
            prisma.refreshToken.count({ where: { expiresAt: { gt: new Date() } } }),
        ]);

        const stats = {
            users: {
                total: totalUsers,
                active: activeUsers,
                inactive: totalUsers - activeUsers,
            },
            content: {
                posts: totalPosts,
                comments: totalComments,
            },
            notifications: {
                total: totalNotifications,
                unread: unreadNotifications,
            },
            auth: {
                pendingVerifications,
                activeSessions: activeRefreshTokens,
            },
            timestamp: new Date().toISOString(),
        };

        console.log('[Stats] Database statistics:', JSON.stringify(stats, null, 2));
        return stats;
    } catch (error) {
        console.error('[Stats] Failed to get database statistics:', error);
        return null;
    }
}

/**
 * Vacuum analyze database tables (PostgreSQL specific)
 * Improves query performance by updating statistics
 * Should run: Weekly
 */
export async function vacuumAnalyze(): Promise<void> {
    try {
        console.log('[Maintenance] Running VACUUM ANALYZE...');

        // PostgreSQL VACUUM ANALYZE
        await prisma.$executeRaw`VACUUM ANALYZE`;

        console.log('[Maintenance] VACUUM ANALYZE completed');
    } catch (error) {
        console.error('[Maintenance] VACUUM ANALYZE failed:', error);
    }
}

/**
 * Start the cleanup job on interval
 * Runs cleanup every hour
 */
export function startCleanupJob(): void {
    // Run immediately on startup (delayed by 10 seconds to let server start)
    setTimeout(() => {
        runAllCleanupTasks();
    }, 10000);

    // Then run every hour
    const ONE_HOUR = 60 * 60 * 1000;
    setInterval(runAllCleanupTasks, ONE_HOUR);

    console.log('[Cleanup] Background job scheduled (runs every hour)');
}

// Export all cleanup functions
export default {
    cleanupExpiredVerificationCodes,
    cleanupExpiredRefreshTokens,
    cleanupOldNotifications,
    runAllCleanupTasks,
    getDatabaseStats,
    vacuumAnalyze,
    startCleanupJob,
};
