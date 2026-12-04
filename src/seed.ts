/**
 * Database Seed Script - Public Read-Only App
 * Run with: npm run db:seed
 * 
 * Creates sample posts for the public information app.
 * Posts are authored by a system "Oltu Belediyesi" account.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
console.log('DB URL:', process.env.DATABASE_URL);

async function main() {
    console.log('🌱 Seeding database for public read-only app...');

    // Create system author (Oltu Belediyesi official account)
    const systemAuthor = await prisma.user.upsert({
        where: { phone: '+905000000000' },
        update: {
            name: 'Oltu',
            surname: 'Belediyesi',
        },
        create: {
            phone: '+905000000000',
            name: 'Oltu',
            surname: 'Belediyesi',
        },
    });

    console.log('👤 System author created:', systemAuthor.id);

    // Delete existing posts to start fresh
    await prisma.postMedia.deleteMany({});
    await prisma.comment.deleteMany({});
    await prisma.post.deleteMany({});

    console.log('🗑️ Cleared existing posts');

    // Create sample posts
    const posts = await Promise.all([
        // DUYURU - Announcement
        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Oltu Belediyesi Hizmet Binası Yeni Çalışma Saatleri',
                content: `Değerli hemşehrilerimiz,

Belediyemiz hizmet binası 1 Ocak 2025 tarihinden itibaren yeni çalışma saatleri ile hizmet verecektir.

Hafta içi: 08:30 - 17:30
Cumartesi: 09:00 - 13:00
Pazar: Kapalı

Acil durumlar için 7/24 çağrı merkezimiz hizmetinizdedir: 0442 811 20 01

Saygılarımızla,
Oltu Belediyesi`,
                category: 'duyuru',
                isPinned: true,
                isImportant: true,
                viewCount: 1250,
                media: {
                    create: [
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=10',
                            width: 800,
                            height: 600,
                        },
                    ],
                },
            },
        }),

        // ETKINLIK - Event
        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Geleneksel Oltu Taşı Festivali 2025',
                content: `Oltu'nun dünyaca ünlü Oltu Taşı'nı tanıtmak amacıyla düzenlenen geleneksel festivalimiz bu yıl da kapılarını açıyor!

📅 Tarih: 15-17 Şubat 2025
📍 Yer: Oltu Kültür Merkezi ve Çevresi

Program:
• Oltu Taşı sergisi ve satış standları
• El sanatları atölyeleri
• Yerel lezzetler fuarı
• Halk oyunları gösterileri
• Konser: TRT Erzurum Radyosu

Tüm hemşehrilerimizi bekleriz!`,
                category: 'etkinlik',
                viewCount: 890,
                media: {
                    create: [
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=20',
                            width: 800,
                            height: 600,
                        },
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=21',
                            width: 800,
                            height: 600,
                        },
                    ],
                },
            },
        }),

        // KESINTI - Outage
        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Planlı Su Kesintisi - Merkez Mahallesi',
                content: `Merkez Mahallesi'nde yapılacak altyapı yenileme çalışmaları nedeniyle su kesintisi uygulanacaktır.

📅 Tarih: 5 Ocak 2025 (Pazar)
⏰ Saat: 09:00 - 17:00
📍 Etkilenen Bölge: Merkez Mahallesi, Cumhuriyet Caddesi ve çevresi

Vatandaşlarımızın gerekli tedbirleri almasını önemle rica ederiz.

Anlayışınız için teşekkür ederiz.`,
                category: 'kesinti',
                isImportant: true,
                viewCount: 2100,
            },
        }),

        // HABER - News
        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Yeni Çocuk Parkı Hizmete Açıldı',
                content: `Belediyemiz tarafından Yeşilyurt Mahallesi'nde inşa edilen yeni çocuk parkı bugün itibariyle hizmete açılmıştır.

Parkımızda:
✅ Modern oyun grupları
✅ Güvenli zemin kaplama
✅ Oturma alanları
✅ Aydınlatma sistemi
✅ Güvenlik kameraları

Parkımız her gün 07:00-22:00 saatleri arasında açık olacaktır.

Çocuklarımıza güzel bir oyun alanı kazandırmaktan mutluluk duyuyoruz.`,
                category: 'haber',
                isPinned: true,
                viewCount: 650,
                media: {
                    create: [
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=30',
                            width: 800,
                            height: 600,
                        },
                    ],
                },
            },
        }),

        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Belediye Başkanı Adem ÇELEBİ\'nden Yeni Yıl Mesajı',
                content: `Değerli Oltu halkı,

Yeni yılı birlikte karşılamanın mutluluğunu yaşıyoruz. 2025 yılında ilçemize kazandıracağımız projelerle hizmet kalitemizi artırmaya devam edeceğiz.

Önceliklerimiz:
• Altyapı ve ulaşım yatırımları
• Gençlerimize yönelik spor ve kültür faaliyetleri
• Çevre ve yeşil alan çalışmaları
• Sosyal belediyecilik uygulamaları

Hep birlikte daha güçlü bir Oltu inşa edeceğiz.

Saygılarımla,
Adem ÇELEBİ
Oltu Belediye Başkanı`,
                category: 'haber',
                viewCount: 920,
                media: {
                    create: [
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=31',
                            width: 800,
                            height: 600,
                        },
                    ],
                },
            },
        }),

        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Oltu\'da Gençlik Merkezi İnşaatı Sürüyor',
                content: `İlçemizin genç nüfusuna modern bir sosyal alan kazandırmak amacıyla inşa edilen Gençlik Merkezi projemiz planlanan takvimde ilerliyor.

Merkezde yer alacak olanaklar:
• Kütüphane ve çalışma salonları
• Spor salonu ve fitness alanı
• Atölye ve etkinlik odaları
• Kafeterya ve dinlenme alanları

Projenin 2025 yazında tamamlanması hedeflenmektedir.`,
                category: 'haber',
                viewCount: 540,
            },
        }),

        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Oltu Taşı El Sanatları Atölyesi Açıldı',
                content: `Geleneksel Oltu Taşı işçiliğini gelecek nesillere aktarmak amacıyla kurulan el sanatları atölyemiz hizmete girmiştir.

Atölyemizde:
• Usta-çırak eğitim programları
• Oltu Taşı işleme teknikleri
• Sergi ve satış alanı

Kayıt ve bilgi: Belediye Kültür Müdürlüğü — 0442 811 20 01`,
                category: 'haber',
                viewCount: 380,
                media: {
                    create: [
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=32',
                            width: 800,
                            height: 600,
                        },
                    ],
                },
            },
        }),

        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Kış Sezonu Karla Mücadele Ekipleri Hazır',
                content: `Belediyemiz kış sezonu boyunca 7/24 görev yapacak karla mücadele ekiplerini ve araç filosunu hazır hale getirmiştir.

Ekiplerimiz:
• 12 kar temizleme aracı
• 45 personel
• 850 ton tuz stoğu

Vatandaşlarımızın yoğun kar yağışı dönemlerinde anlayış göstermesini rica ederiz.`,
                category: 'haber',
                viewCount: 710,
            },
        }),

        // PROJE - Project
        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Cumhuriyet Caddesi Yenileme Projesi Tamamlandı',
                content: `İlçemizin ana arterlerinden Cumhuriyet Caddesi yenileme projesi başarıyla tamamlanmıştır.

Yapılan çalışmalar:
• 2 km asfalt yenileme
• Yaya kaldırımı düzenlemesi
• LED sokak aydınlatması
• Bisiklet yolu
• Engelli erişim rampaları
• Peyzaj düzenlemesi

Proje Bedeli: 12.500.000 TL
Tamamlanma Süresi: 6 ay

Hemşehrilerimize hayırlı olsun!`,
                category: 'proje',
                viewCount: 1800,
                media: {
                    create: [
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=40',
                            width: 800,
                            height: 600,
                        },
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=41',
                            width: 800,
                            height: 600,
                        },
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=42',
                            width: 800,
                            height: 600,
                        },
                    ],
                },
            },
        }),

        // ÇEVRE - Environment
        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Ağaç Dikme Kampanyası Başlıyor',
                content: `"Yeşil Oltu" projemiz kapsamında ağaç dikme kampanyası başlatıyoruz!

🌳 Hedef: 10.000 fidan
📅 Başlangıç: 21 Mart 2025 (Nevruz)
📍 Dikme Alanları: İlçe geneli belirlenen noktalar

Katılmak isteyen vatandaşlarımız belediyemize başvurabilir. Her katılımcıya bir fidan hediye edilecektir.

Daha yeşil bir Oltu için hep birlikte!

Başvuru: 0442 811 20 01`,
                category: 'cevre',
                viewCount: 420,
                media: {
                    create: [
                        {
                            type: 'image',
                            url: 'https://picsum.photos/800/600?random=50',
                            width: 800,
                            height: 600,
                        },
                    ],
                },
            },
        }),

        // ACIL - Emergency
        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Kar Yağışı Uyarısı - Dikkatli Olun!',
                content: `Meteoroloji Genel Müdürlüğü'nden alınan bilgiye göre ilçemizde önümüzdeki 3 gün yoğun kar yağışı beklenmektedir.

⚠️ Uyarılar:
• Zorunlu olmadıkça dışarı çıkmayın
• Araçlarınızda kış lastiği ve zincir bulundurun
• Yaşlı ve engelli komşularınızı kontrol edin
• Acil durumlarda 112'yi arayın

Belediye ekiplerimiz 7/24 görev başındadır.

Kar temizleme ihbar hattı: 0442 811 20 02`,
                category: 'acil',
                isPinned: true,
                isImportant: true,
                viewCount: 3200,
            },
        }),

        // Another DUYURU
        prisma.post.create({
            data: {
                authorId: systemAuthor.id,
                title: 'Emlak Vergisi Son Ödeme Tarihi Yaklaşıyor',
                content: `2024 yılı 2. taksit emlak vergisi son ödeme tarihi: 30 Kasım 2024

Ödeme Yerleri:
• Belediye veznesine
• Banka şubelerinden
• İnternet bankacılığından
• PTT şubelerinden

Zamanında ödeme yapan vatandaşlarımıza teşekkür ederiz.

Gecikme zammı uygulanmaması için son tarihe dikkat ediniz.`,
                category: 'duyuru',
                viewCount: 780,
            },
        }),
    ]);

    console.log('📝 Posts created:', posts.length);

    // Create sample comments (anonymous display style for public app)
    const comments = await Promise.all([
        prisma.comment.create({
            data: {
                postId: posts[0].id,
                userId: systemAuthor.id,
                content: 'Yeni çalışma saatleri çok uygun olmuş, teşekkürler.',
            },
        }),
        prisma.comment.create({
            data: {
                postId: posts[0].id,
                userId: systemAuthor.id,
                content: 'Cumartesi günleri de açık olması çok iyi.',
            },
        }),
        prisma.comment.create({
            data: {
                postId: posts[1].id,
                userId: systemAuthor.id,
                content: 'Oltu Taşı festivalini dört gözle bekliyoruz!',
            },
        }),
        prisma.comment.create({
            data: {
                postId: posts[3].id,
                userId: systemAuthor.id,
                content: 'Çocuklar çok sevdi, emeği geçen herkese teşekkürler.',
            },
        }),
        prisma.comment.create({
            data: {
                postId: posts[4].id,
                userId: systemAuthor.id,
                content: 'Cadde çok güzel olmuş, bisiklet yolu harika bir fikir.',
            },
        }),
    ]);

    console.log('💬 Comments created:', comments.length);

    console.log('✅ Seed completed successfully!');
    console.log('');
    console.log('📊 Summary:');
    console.log(`   - ${posts.length} posts created`);
    console.log(`   - ${comments.length} comments created`);
    console.log('');
    console.log('🚀 Start the backend with: npm run dev');
}

main()
    .catch((e) => {
        console.error('❌ Seed failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
