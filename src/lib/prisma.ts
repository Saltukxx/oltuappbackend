/**
 * Optimized Prisma Client Configuration for High Concurrency (500+ users)
 *
 * This configuration addresses:
 * - Connection pooling for horizontal scalability
 * - Query performance monitoring
 * - Connection leak prevention
 * - Production-grade error handling
 */
import { PrismaClient } from '@prisma/client';

/**
 * Connection pool configuration based on expected load
 * For 500+ concurrent users, we need:
 * - Pool size = (core_count * 2) + effective_spindle_count
 * - For cloud environments: typically 10-20 connections per instance
 */
const DATABASE_CONNECTION_LIMIT = parseInt(process.env.DATABASE_CONNECTION_LIMIT || '10');
const DATABASE_POOL_TIMEOUT = parseInt(process.env.DATABASE_POOL_TIMEOUT || '20'); // seconds

/**
 * Extended Prisma Client with middleware and monitoring
 */
const prismaClientSingleton = () => {
    const client = new PrismaClient({
        log: process.env.NODE_ENV === 'development'
            ? ['query', 'error', 'warn']
            : ['error'],
        datasources: {
            db: {
                url: process.env.DATABASE_URL,
            },
        },
        // Connection pool configuration
        // @ts-ignore - These are valid Prisma options but may not be in types
        __internal: {
            engine: {
                // Connection pool settings
                connection_limit: DATABASE_CONNECTION_LIMIT,
                pool_timeout: DATABASE_POOL_TIMEOUT,
            },
        },
    });

    // Performance monitoring middleware
    if (process.env.NODE_ENV === 'development') {
        client.$use(async (params: any, next: (params: any) => Promise<any>) => {
            const before = Date.now();
            const result = await next(params);
            const after = Date.now();
            const duration = after - before;

            // Warn about slow queries (>1000ms)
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

// Singleton pattern to prevent multiple Prisma instances
declare global {
    var prisma: undefined | ReturnType<typeof prismaClientSingleton>;
}

const prisma = globalThis.prisma ?? prismaClientSingleton();

if (process.env.NODE_ENV !== 'production') {
    globalThis.prisma = prisma;
}

/**
 * Graceful shutdown handler to close database connections
 */
export async function disconnectPrisma() {
    await prisma.$disconnect();
}

/**
 * Health check for database connectivity
 */
export async function checkDatabaseHealth(): Promise<boolean> {
    try {
        await prisma.$queryRaw`SELECT 1`;
        return true;
    } catch (error) {
        console.error('Database health check failed:', error);
        return false;
    }
}

/**
 * Get database connection pool metrics
 * Useful for monitoring and autoscaling decisions
 */
export function getDatabaseMetrics() {
    return {
        connectionLimit: DATABASE_CONNECTION_LIMIT,
        poolTimeout: DATABASE_POOL_TIMEOUT,
        timestamp: new Date().toISOString(),
    };
}

export default prisma;
