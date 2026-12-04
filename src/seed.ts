/**
 * Development seed CLI: `npm run db:seed` (opt-in, dev only, empty DB only).
 * See src/seed/sample-data.ts for the safety rules.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { runSeed, SeedRefusedError } from './seed/sample-data.js';

const prisma = new PrismaClient();

async function main() {
    const optIn = process.env.SEED_SAMPLE_DATA === 'yes' || process.argv.includes('--yes');
    const result = await runSeed(prisma, { nodeEnv: process.env.NODE_ENV, optIn });
    console.log(`Seeded ${result.posts} sample posts and ${result.places} sample place (all labelled [Örnek]).`);
}

main()
    .catch((error) => {
        if (error instanceof SeedRefusedError) {
            console.error(error.message);
        } else {
            console.error('Seed failed:', error);
        }
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
