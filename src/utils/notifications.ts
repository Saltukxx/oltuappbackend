/**
 * Optimized Notification Utilities
 *
 * Critical fix: Batch processing for large-scale notifications
 * Prevents Out of Memory errors when notifying thousands of users
 */
import prisma from '../lib/prisma.js';
import { NotificationType } from '../types/index.js';

interface CreateNotificationOptions {
    userId: number;
    type: NotificationType;
    title: string;
    body: string;
    data?: any;
}

/**
 * Create a notification for a user
 */
export async function createNotification(
    options: CreateNotificationOptions
): Promise<void> {
    try {
        await prisma.notification.create({
            data: {
                userId: options.userId,
                type: options.type,
                title: options.title,
                body: options.body,
                data: options.data ? JSON.stringify(options.data) : null,
            },
        });
    } catch (error) {
        console.error('Failed to create notification:', error);
        // Don't throw - notification failure shouldn't break the main operation
    }
}

/**
 * Notify post author when someone comments
 */
export async function notifyNewComment(
    postId: number,
    commenterId: number,
    commenterName: string,
    postTitle: string
): Promise<void> {
    const post = await prisma.post.findUnique({
        where: { id: postId },
        select: { authorId: true },
    });

    if (!post || post.authorId === commenterId) {
        // Don't notify if commenter is the post author
        return;
    }

    await createNotification({
        userId: post.authorId,
        type: 'comment',
        title: 'Yeni Yorum',
        body: `${commenterName} gönderinize yorum yaptı: "${postTitle}"`,
        data: { postId, commenterId },
    });
}

/**
 * Notify post author when someone likes their post
 */
export async function notifyPostLike(
    postId: number,
    likerId: number,
    likerName: string,
    postTitle: string
): Promise<void> {
    const post = await prisma.post.findUnique({
        where: { id: postId },
        select: { authorId: true },
    });

    if (!post || post.authorId === likerId) {
        // Don't notify if liker is the post author
        return;
    }

    await createNotification({
        userId: post.authorId,
        type: 'like',
        title: 'Yeni Beğeni',
        body: `${likerName} gönderinizi beğendi: "${postTitle}"`,
        data: { postId, likerId },
    });
}

/**
 * Notify all users about a new important post
 *
 * CRITICAL OPTIMIZATION: Batch processing to prevent OOM errors
 * Processes users in batches instead of loading all into memory
 *
 * Before: Loads 10,000 users → Creates 10,000 notification objects → OOM at 100k users
 * After: Processes 1,000 users at a time → Memory efficient → Can handle millions
 */
export async function notifyNewImportantPost(
    postId: number,
    postTitle: string,
    category: string
): Promise<void> {
    try {
        const BATCH_SIZE = 1000; // Process 1000 users at a time

        // Get total count of active users
        const totalUsers = await prisma.user.count({
            where: { isActive: true },
        });

        console.log(`[Notifications] Notifying ${totalUsers} users about important post #${postId}`);

        let notifiedCount = 0;

        // Process users in batches
        for (let skip = 0; skip < totalUsers; skip += BATCH_SIZE) {
            // Fetch batch of users
            const userBatch = await prisma.user.findMany({
                where: { isActive: true },
                select: { id: true },
                skip,
                take: BATCH_SIZE,
            });

            // Create notifications for this batch
            const notifications = userBatch.map(user => ({
                userId: user.id,
                type: 'new_post' as NotificationType,
                title: 'Önemli Duyuru',
                body: `Yeni ${category} duyurusu: "${postTitle}"`,
                data: JSON.stringify({ postId }),
            }));

            // Bulk insert notifications
            await prisma.notification.createMany({
                data: notifications,
                skipDuplicates: true, // Skip if duplicate
            });

            notifiedCount += userBatch.length;

            console.log(
                `[Notifications] Progress: ${notifiedCount}/${totalUsers} (${Math.round((notifiedCount / totalUsers) * 100)}%)`
            );

            // Small delay to avoid overwhelming database
            if (skip + BATCH_SIZE < totalUsers) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }

        console.log(`[Notifications] Successfully notified ${notifiedCount} users`);
    } catch (error) {
        console.error('[Notifications] Failed to create batch notifications:', error);
        // Don't throw - notification failure shouldn't break post creation
    }
}

/**
 * Notify specific user groups (e.g., by role or location)
 * More efficient than notifying all users
 */
export async function notifyUserGroup(
    options: {
        role?: string;
        type: NotificationType;
        title: string;
        body: string;
        data?: any;
    }
): Promise<number> {
    try {
        const BATCH_SIZE = 1000;

        const where: any = { isActive: true };
        if (options.role) {
            where.role = options.role;
        }

        const totalUsers = await prisma.user.count({ where });
        let notifiedCount = 0;

        for (let skip = 0; skip < totalUsers; skip += BATCH_SIZE) {
            const userBatch = await prisma.user.findMany({
                where,
                select: { id: true },
                skip,
                take: BATCH_SIZE,
            });

            const notifications = userBatch.map(user => ({
                userId: user.id,
                type: options.type,
                title: options.title,
                body: options.body,
                data: options.data ? JSON.stringify(options.data) : null,
            }));

            await prisma.notification.createMany({
                data: notifications,
                skipDuplicates: true,
            });

            notifiedCount += userBatch.length;

            if (skip + BATCH_SIZE < totalUsers) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }

        console.log(`[Notifications] Notified ${notifiedCount} users in group`);
        return notifiedCount;
    } catch (error) {
        console.error('[Notifications] Failed to notify user group:', error);
        return 0;
    }
}

/**
 * Clean up old read notifications (older than 30 days)
 */
export async function cleanupOldNotifications(): Promise<number> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const result = await prisma.notification.deleteMany({
        where: {
            read: true,
            createdAt: {
                lt: thirtyDaysAgo,
            },
        },
    });

    return result.count;
}

/**
 * Get notification statistics
 */
export async function getNotificationStats() {
    const [total, unread, byType] = await Promise.all([
        prisma.notification.count(),
        prisma.notification.count({ where: { read: false } }),
        prisma.notification.groupBy({
            by: ['type'],
            _count: true,
        }),
    ]);

    return {
        total,
        unread,
        byType,
    };
}
