/**
 * Prisma Client — connection pool via DATABASE_URL query params
 * (e.g. ?connection_limit=10&pool_timeout=20)
 */
import { PrismaClient } from '@prisma/client';

const prismaClientSingleton = () => {
    const client = new PrismaClient({
        log: process.env.NODE_ENV === 'development'
            ? ['query', 'error', 'warn']
            : ['error'],
    });

    if (process.env.NODE_ENV === 'development') {
        client.$use(async (params, next) => {
            const before = Date.now();
            const result = await next(params);
            const duration = Date.now() - before;

            if (duration > 1000) {
                console.warn(
                    `[SLOW QUERY] ${params.model}.${params.action} took ${duration}ms`
                );
            }

            return result;
        });
    }

    return client;
};

declare global {
    var prisma: undefined | ReturnType<typeof prismaClientSingleton>;
}

const prisma = globalThis.prisma ?? prismaClientSingleton();

if (process.env.NODE_ENV !== 'production') {
    globalThis.prisma = prisma;
}

export async function disconnectPrisma() {
    await prisma.$disconnect();
}

export async function checkDatabaseHealth(): Promise<boolean> {
    try {
        await prisma.$queryRaw`SELECT 1`;
        return true;
    } catch (error) {
        console.error('Database health check failed:', error);
        return false;
    }
}

export default prisma;
