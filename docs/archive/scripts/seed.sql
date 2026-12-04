-- Seed data for public read-only app

-- Create system author (Oltu Belediyesi)
INSERT INTO users (phone, name, surname, role) 
VALUES ('+905000000000', 'Oltu', 'Belediyesi', 'admin')
ON CONFLICT (phone) DO UPDATE SET name = 'Oltu', surname = 'Belediyesi';

-- Get the system author ID
DO $$
DECLARE
    author_id INTEGER;
    post1_id INTEGER;
    post2_id INTEGER;
    post3_id INTEGER;
    post4_id INTEGER;
    post5_id INTEGER;
    post6_id INTEGER;
    post7_id INTEGER;
    post8_id INTEGER;
BEGIN
    SELECT id INTO author_id FROM users WHERE phone = '+905000000000';

    -- Delete existing posts
    DELETE FROM post_media;
    DELETE FROM comments;
    DELETE FROM posts;

    -- DUYURU 1 - Important Announcement
    INSERT INTO posts (author_id, title, content, category, is_pinned, is_important, view_count)
    VALUES (author_id, 
        'Oltu Belediyesi Hizmet Binası Yeni Çalışma Saatleri',
        E'Değerli hemşehrilerimiz,\n\nBelediyemiz hizmet binası 1 Ocak 2025 tarihinden itibaren yeni çalışma saatleri ile hizmet verecektir.\n\nHafta içi: 08:30 - 17:30\nCumartesi: 09:00 - 13:00\nPazar: Kapalı\n\nAcil durumlar için 7/24 çağrı merkezimiz hizmetinizdedir: 0442 811 20 01\n\nSaygılarımızla,\nOltu Belediyesi',
        'duyuru', true, true, 1250)
    RETURNING id INTO post1_id;

    INSERT INTO post_media (post_id, type, url, width, height)
    VALUES (post1_id, 'image', 'https://picsum.photos/800/600?random=10', 800, 600);

    -- ETKINLIK - Festival
    INSERT INTO posts (author_id, title, content, category, view_count)
    VALUES (author_id,
        'Geleneksel Oltu Taşı Festivali 2025',
        E'Oltu''nun dünyaca ünlü Oltu Taşı''nı tanıtmak amacıyla düzenlenen geleneksel festivalimiz bu yıl da kapılarını açıyor!\n\n📅 Tarih: 15-17 Şubat 2025\n📍 Yer: Oltu Kültür Merkezi ve Çevresi\n\nProgram:\n• Oltu Taşı sergisi ve satış standları\n• El sanatları atölyeleri\n• Yerel lezzetler fuarı\n• Halk oyunları gösterileri\n• Konser: TRT Erzurum Radyosu\n\nTüm hemşehrilerimizi bekleriz!',
        'etkinlik', 890)
    RETURNING id INTO post2_id;

    INSERT INTO post_media (post_id, type, url, width, height)
    VALUES (post2_id, 'image', 'https://picsum.photos/800/600?random=20', 800, 600),
           (post2_id, 'image', 'https://picsum.photos/800/600?random=21', 800, 600);

    -- KESINTI - Outage
    INSERT INTO posts (author_id, title, content, category, is_important, view_count)
    VALUES (author_id,
        'Planlı Su Kesintisi - Merkez Mahallesi',
        E'Merkez Mahallesi''nde yapılacak altyapı yenileme çalışmaları nedeniyle su kesintisi uygulanacaktır.\n\n📅 Tarih: 5 Ocak 2025 (Pazar)\n⏰ Saat: 09:00 - 17:00\n📍 Etkilenen Bölge: Merkez Mahallesi, Cumhuriyet Caddesi ve çevresi\n\nVatandaşlarımızın gerekli tedbirleri almasını önemle rica ederiz.\n\nAnlayışınız için teşekkür ederiz.',
        'kesinti', true, 2100)
    RETURNING id INTO post3_id;

    -- HABER - News
    INSERT INTO posts (author_id, title, content, category, view_count)
    VALUES (author_id,
        'Yeni Çocuk Parkı Hizmete Açıldı',
        E'Belediyemiz tarafından Yeşilyurt Mahallesi''nde inşa edilen yeni çocuk parkı bugün itibariyle hizmete açılmıştır.\n\nParkımızda:\n✅ Modern oyun grupları\n✅ Güvenli zemin kaplama\n✅ Oturma alanları\n✅ Aydınlatma sistemi\n✅ Güvenlik kameraları\n\nParkımız her gün 07:00-22:00 saatleri arasında açık olacaktır.\n\nÇocuklarımıza güzel bir oyun alanı kazandırmaktan mutluluk duyuyoruz.',
        'haber', 650)
    RETURNING id INTO post4_id;

    INSERT INTO post_media (post_id, type, url, width, height)
    VALUES (post4_id, 'image', 'https://picsum.photos/800/600?random=30', 800, 600);

    -- PROJE - Project
    INSERT INTO posts (author_id, title, content, category, view_count)
    VALUES (author_id,
        'Cumhuriyet Caddesi Yenileme Projesi Tamamlandı',
        E'İlçemizin ana arterlerinden Cumhuriyet Caddesi yenileme projesi başarıyla tamamlanmıştır.\n\nYapılan çalışmalar:\n• 2 km asfalt yenileme\n• Yaya kaldırımı düzenlemesi\n• LED sokak aydınlatması\n• Bisiklet yolu\n• Engelli erişim rampaları\n• Peyzaj düzenlemesi\n\nProje Bedeli: 12.500.000 TL\nTamamlanma Süresi: 6 ay\n\nHemşehrilerimize hayırlı olsun!',
        'proje', 1800)
    RETURNING id INTO post5_id;

    INSERT INTO post_media (post_id, type, url, width, height)
    VALUES (post5_id, 'image', 'https://picsum.photos/800/600?random=40', 800, 600),
           (post5_id, 'image', 'https://picsum.photos/800/600?random=41', 800, 600),
           (post5_id, 'image', 'https://picsum.photos/800/600?random=42', 800, 600);

    -- CEVRE - Environment
    INSERT INTO posts (author_id, title, content, category, view_count)
    VALUES (author_id,
        'Ağaç Dikme Kampanyası Başlıyor',
        E'"Yeşil Oltu" projemiz kapsamında ağaç dikme kampanyası başlatıyoruz!\n\n🌳 Hedef: 10.000 fidan\n📅 Başlangıç: 21 Mart 2025 (Nevruz)\n📍 Dikme Alanları: İlçe geneli belirlenen noktalar\n\nKatılmak isteyen vatandaşlarımız belediyemize başvurabilir. Her katılımcıya bir fidan hediye edilecektir.\n\nDaha yeşil bir Oltu için hep birlikte!\n\nBaşvuru: 0442 811 20 01',
        'cevre', 420)
    RETURNING id INTO post6_id;

    INSERT INTO post_media (post_id, type, url, width, height)
    VALUES (post6_id, 'image', 'https://picsum.photos/800/600?random=50', 800, 600);

    -- ACIL - Emergency
    INSERT INTO posts (author_id, title, content, category, is_pinned, is_important, view_count)
    VALUES (author_id,
        'Kar Yağışı Uyarısı - Dikkatli Olun!',
        E'Meteoroloji Genel Müdürlüğü''nden alınan bilgiye göre ilçemizde önümüzdeki 3 gün yoğun kar yağışı beklenmektedir.\n\n⚠️ Uyarılar:\n• Zorunlu olmadıkça dışarı çıkmayın\n• Araçlarınızda kış lastiği ve zincir bulundurun\n• Yaşlı ve engelli komşularınızı kontrol edin\n• Acil durumlarda 112''yi arayın\n\nBelediye ekiplerimiz 7/24 görev başındadır.\n\nKar temizleme ihbar hattı: 0442 811 20 02',
        'acil', true, true, 3200)
    RETURNING id INTO post7_id;

    -- DUYURU 2 - Tax Reminder  
    INSERT INTO posts (author_id, title, content, category, view_count)
    VALUES (author_id,
        'Emlak Vergisi Son Ödeme Tarihi Yaklaşıyor',
        E'2024 yılı 2. taksit emlak vergisi son ödeme tarihi: 30 Kasım 2024\n\nÖdeme Yerleri:\n• Belediye veznesine\n• Banka şubelerinden\n• İnternet bankacılığından\n• PTT şubelerinden\n\nZamanında ödeme yapan vatandaşlarımıza teşekkür ederiz.\n\nGecikme zammı uygulanmaması için son tarihe dikkat ediniz.',
        'duyuru', 780)
    RETURNING id INTO post8_id;

    -- Create sample comments
    INSERT INTO comments (post_id, user_id, content) VALUES
        (post1_id, author_id, 'Yeni çalışma saatleri çok uygun olmuş, teşekkürler.'),
        (post1_id, author_id, 'Cumartesi günleri de açık olması çok iyi.'),
        (post2_id, author_id, 'Oltu Taşı festivalini dört gözle bekliyoruz!'),
        (post4_id, author_id, 'Çocuklar çok sevdi, emeği geçen herkese teşekkürler.'),
        (post5_id, author_id, 'Cadde çok güzel olmuş, bisiklet yolu harika bir fikir.');

    RAISE NOTICE 'Seed completed: 8 posts and 5 comments created';
END$$;
