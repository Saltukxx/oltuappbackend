/**
 * Development sample data.
 *
 * Safety rules (enforced by runSeed, covered by tests):
 *   - never runs when NODE_ENV=production,
 *   - needs an explicit opt-in (SEED_SAMPLE_DATA=yes or the --yes flag),
 *   - only writes into an empty database (no posts and no places); it never deletes.
 *
 * Every sample is labelled "[Örnek]" and has source="seed". No real people,
 * phone numbers, dates of real events or statements in anyone's name.
 */
import type { PrismaClient } from '@prisma/client';
import { buildSearchText } from '../lib/turkish.js';

export class SeedRefusedError extends Error {}

export interface SeedOptions {
    nodeEnv: string | undefined;
    optIn: boolean;
    now?: Date;
}

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export async function assertSeedAllowed(prisma: PrismaClient, options: SeedOptions): Promise<void> {
    if (options.nodeEnv === 'production') {
        throw new SeedRefusedError('Seed refused: NODE_ENV=production. Sample data is for development only.');
    }
    if (!options.optIn) {
        throw new SeedRefusedError('Seed refused: explicit opt-in required (SEED_SAMPLE_DATA=yes or --yes).');
    }
    const [posts, places] = await Promise.all([prisma.post.count(), prisma.touristicPlace.count()]);
    if (posts > 0 || places > 0) {
        throw new SeedRefusedError(
            `Seed refused: database is not empty (${posts} posts, ${places} places). It only seeds an empty database.`
        );
    }
}

export async function runSeed(prisma: PrismaClient, options: SeedOptions): Promise<{ posts: number; places: number }> {
    await assertSeedAllowed(prisma, options);
    const now = options.now ?? new Date();
    const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);

    const author = await prisma.user.upsert({
        where: { phone: '+905000000000' },
        update: {},
        create: { phone: '+905000000000', name: 'Oltu', surname: 'Belediyesi' },
    });

    const samples = [
        {
            title: '[Örnek] Hizmet binası çalışma saatleri',
            content: 'Bu bir örnek duyurudur. Geliştirme ortamında listeleri ve detay ekranını denemek için oluşturulmuştur.',
            category: 'duyuru',
            isPinned: true,
            publishedAt: at(-1 * HOUR),
        },
        {
            title: '[Örnek] Kültür etkinliği',
            content: 'Bu bir örnek etkinliktir. Takvime ekle ve yol tarifi düğmelerini denemek için başlangıç, bitiş ve konum bilgisi içerir.',
            category: 'etkinlik',
            publishedAt: at(-2 * HOUR),
            eventStartsAt: at(3 * DAY),
            eventEndsAt: at(3 * DAY + 3 * HOUR),
            locationName: 'Örnek Kültür Merkezi',
            locationAddress: 'Örnek Mahallesi, Oltu / Erzurum',
            latitude: 40.5456,
            longitude: 41.9946,
        },
        {
            title: '[Örnek] Planlı su kesintisi',
            content: 'Bu bir örnek kesinti duyurusudur. Geçerlilik aralığı ve etkilenen bölgeler alanlarını denemek içindir.',
            category: 'kesinti',
            isImportant: true,
            publishedAt: at(-3 * HOUR),
            validFrom: at(1 * DAY),
            validUntil: at(1 * DAY + 6 * HOUR),
            affectedAreas: ['Örnek Mahallesi', 'Deneme Sokak'],
        },
        {
            title: '[Örnek] KAR YAĞIŞI UYARISI',
            content: 'Bu bir örnek acil duyurudur. Kar yağışı ve buzlanma metni Türkçe arama (I/ı, İ/i) testleri için kullanılır.',
            category: 'acil',
            isImportant: true,
            publishedAt: at(-4 * HOUR),
            validFrom: at(-4 * HOUR),
            validUntil: at(1 * DAY),
            sourceName: 'Örnek Kaynak',
            sourceUrl: 'https://example.org/ornek-kaynak',
        },
        {
            title: '[Örnek] Yeni yıl hazırlıkları haberi',
            content: 'Bu bir örnek haberdir. Yıl sonu çalışmaları hakkında genel bir metin; gerçek bir olay veya kişiyi anlatmaz.',
            category: 'haber',
            publishedAt: at(-5 * HOUR),
        },
        {
            title: '[Örnek] Park düzenleme projesi',
            content: 'Bu bir örnek proje kaydıdır. Görsel galerisi, açıklama ve erişilebilirlik metni alanlarını denemek içindir.',
            category: 'proje',
            publishedAt: at(-6 * HOUR),
            media: [
                {
                    type: 'image',
                    url: 'https://picsum.photos/seed/oltu-sample-1/1200/800',
                    width: 1200,
                    height: 800,
                    caption: 'Örnek görsel (stok fotoğraf)',
                    altText: 'Rastgele stok fotoğraf',
                },
            ],
        },
        {
            title: '[Örnek] Çevre temizliği çağrısı',
            content: 'Bu bir örnek çevre duyurusudur. Çelebi, ağaç, şehir gibi Türkçe karakterli kelimeler arama testleri içindir.',
            category: 'cevre',
            publishedAt: at(-7 * HOUR),
        },
    ];

    for (const sample of samples) {
        const { media, ...data } = sample as typeof sample & { media?: Array<Record<string, unknown>> };
        await prisma.post.create({
            data: {
                ...data,
                authorId: author.id,
                source: 'seed',
                searchText: buildSearchText(data.title, data.content),
                media: media ? { create: media as never } : undefined,
            },
        });
    }

    await prisma.touristicPlace.create({
        data: {
            name: '[Örnek] Tarihi mekan',
            shortDescription: 'Örnek kısa açıklama',
            description: 'Bu bir örnek gezilecek yer kaydıdır; yapılandırılmış çalışma saatlerini denemek içindir.',
            category: 'tarihi',
            imageUrl: 'https://picsum.photos/seed/oltu-sample-place/1200/800',
            gallery: JSON.stringify(['https://picsum.photos/seed/oltu-sample-place-2/1200/800']),
            location: JSON.stringify({ latitude: 40.5456, longitude: 41.9946, address: 'Örnek adres, Oltu' }),
            visitingHours: '09:00-17:00',
            openingHours: {
                timezone: 'Europe/Istanbul',
                weekly: {
                    mon: [{ open: '09:00', close: '17:00' }],
                    tue: [{ open: '09:00', close: '17:00' }],
                    wed: [{ open: '09:00', close: '17:00' }],
                    thu: [{ open: '09:00', close: '17:00' }],
                    fri: [{ open: '09:00', close: '17:00' }],
                    sat: [{ open: '10:00', close: '16:00' }],
                },
                notes: 'Örnek veri',
            },
            entranceFee: null,
            tips: JSON.stringify(['Örnek ipucu']),
        },
    });

    return { posts: samples.length, places: 1 };
}
