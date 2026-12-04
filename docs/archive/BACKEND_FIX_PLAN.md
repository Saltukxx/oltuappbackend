# Backend Düzeltme Planı — Oltu Belediyesi API

> Bu belge, backend analizinde tespit edilen hata, edge-case ve ölü kod
> sorunlarının çözüm planını içerir. Öncelik sırasına göre düzenlenmiştir.
> Tarih: 2026-06-28

## Özet

| # | Sorun | Önem | Dosya | Durum |
|---|-------|------|-------|-------|
| 1 | Turistik mekan oluşturma her zaman 500 veriyor (JSON tip uyumsuzluğu) | 🔴 Yüksek | `routes/touristic-places.ts` | [ ] |
| 2 | Süresi dolmuş token yanlış hata kodu döndürüyor (`instanceof` sırası) | 🔴 Yüksek | `middleware/auth.ts`, `routes/admin-auth.ts` | [ ] |
| 3 | Rate limiting tanımlı ama hiç uygulanmıyor (admin login brute-force) | 🔴 Yüksek | `index.ts`, `middleware/rateLimiter.ts` | [ ] |
| 4 | Negatif `limit`/`page` public endpoint'lerde 500 hatası | 🟠 Orta | `routes/*.public.ts` | [ ] |
| 5 | Görüntülenme sayısı (viewCount) ciddi şekilde eksik sayılıyor | 🟠 Orta | `routes/posts.public.ts` | [ ] |
| 6 | Admin mekan değişiklikleri 10 dk cache nedeniyle görünmüyor | 🟠 Orta | `routes/touristic-places.ts` | [ ] |
| 7 | JWT secret çözümlemesi tutarsız + boot doğrulaması çağrılmıyor | 🟠 Orta | `middleware/auth.ts`, `routes/admin-auth.ts`, `index.ts` | [ ] |
| 8 | `requireAdmin` ile `requireModerator` aynı (admin-only kapı yok) | 🟠 Orta | `middleware/admin.ts` | [ ] |
| 9 | 500 hatalarında iç hata mesajları client'a sızıyor | 🟠 Orta | `middleware/errorHandler.ts` | [ ] |
| 10 | Hijyen: FIFO "LRU", ölü Prisma pool config, tip uyumsuzluğu vb. | 🟡 Düşük | çeşitli | [ ] |
| 11 | Ölü/bağlanmamış kod temizliği | 🟡 Düşük | çeşitli | [ ] |

---

## 🔴 Yüksek Öncelik

### 1. Turistik mekan oluşturma — JSON serileştirme uyumsuzluğu

**Sorun:** `schema.prisma` içinde `gallery`, `location`, `tips` alanları `String`
(JSON string) tipinde. Ancak `touristic-places.ts` create/update yolları bu alanlara
ham array/object yazıyor → Prisma validation hatası → her `POST /v1/admin/places` 500.

**Çözüm:**
- `routes/touristic-places.ts` create (`~satır 90`) ve update (`~satır 148`) içinde
  yazma sırasında `JSON.stringify(...)` uygula:
  ```ts
  gallery: JSON.stringify(gallery || []),
  location: JSON.stringify(location || {}),
  tips: JSON.stringify(tips || []),
  ```
  update için de koşullu alanlarda aynı dönüşümü uygula.
- **Alternatif (önerilen, daha temiz):** PostgreSQL kullanıldığı için şema alanlarını
  native `Json` tipine çevir (`gallery Json @default("[]")` vb.), ardından
  `places.public.ts` içindeki `parseJsonField` ayrıştırmasını kaldır. Bu, SQLite'tan
  kalma teknik borcu tamamen ortadan kaldırır. Migration gerektirir.
- **Doğrulama (validation) ekle:** mekan create için bir Zod şeması oluştur
  (`validators/place.validator.ts`) ve `validate()` middleware ile bağla.

**Test:** `POST /v1/admin/places` ile minimum alanlarla ve dolu gallery/tips ile
mekan oluştur, ardından `GET /v1/places/:id` ile doğru parse edildiğini doğrula.

---

### 2. Süresi dolmuş token yanlış hata kodu döndürüyor

**Sorun:** `TokenExpiredError`, `JsonWebTokenError`'dan türer. Kod önce
`JsonWebTokenError`'ı kontrol ettiği için `TOKEN_EXPIRED` dalı asla çalışmıyor;
süresi dolmuş tokenlar `INVALID_TOKEN` olarak dönüyor. Mobil istemci sessiz
yeniden-login kararını bu koda göre veremiyor.

**Çözüm:** `middleware/auth.ts` (~satır 112) ve `routes/admin-auth.ts` (~satır 162)
içinde `instanceof` kontrol sırasını ters çevir — önce spesifik olan:
```ts
if (error instanceof jwt.TokenExpiredError) { /* TOKEN_EXPIRED */ }
if (error instanceof jwt.JsonWebTokenError) { /* INVALID_TOKEN */ }
```

**Test:** Geçmiş `exp` ile imzalanmış bir token gönder; yanıtın `TOKEN_EXPIRED`
kodu döndürdüğünü doğrula.

---

### 3. Rate limiting tanımlı ama uygulanmıyor

**Sorun:** `rateLimiter.ts` limiter'ları export ediyor ama hiçbir yerde import
edilmiyor. Admin login (tek paylaşımlı şifre) sınırsız brute-force'a açık.

**Çözüm:** `index.ts` içinde limiter'ları bağla:
- Global: tüm `/v1` rotalarına `apiLimiter` (örn. `app.use('/v1', apiLimiter)`).
- Login: `adminAuthRouter.post('/login', authLimiter, ...)` veya
  `app.use('/v1/admin-auth/login', authLimiter)`.
- `admin-auth.ts:58` içindeki yanıltıcı "Already handled..." yorumunu kaldır.
- **Not:** Reverse proxy (nginx) arkasında `app.set('trust proxy', 1)` ayarla,
  aksi halde tüm istekler tek IP gibi görünüp limiter yanlış çalışır.
- Üretimde dağıtık (multi-instance) çalışacaksa Redis tabanlı store kullan
  (`rate-limit-redis`), yoksa her instance ayrı sayar.

**Test:** 6 ardışık hatalı login denemesi → 6.'nın `TOO_MANY_AUTH_ATTEMPTS` (429)
döndürdüğünü doğrula.

---

## 🟠 Orta Öncelik

### 4. Negatif `limit`/`page` 500 hatasına yol açıyor

**Sorun:** `Math.min(parseInt(limit) || 20, 50)` negatif değerleri geçiriyor
(`take: -5` → Prisma hata). `page=-3` → negatif `skip` → hata.

**Çözüm:**
- En basit: değerleri kıskaca (clamp) al:
  ```ts
  const page = Math.max(parseInt(req.query.page as string) || 1, 1);
  const rawLimit = parseInt(req.query.limit as string) || 20;
  const limit = Math.min(Math.max(rawLimit, 1), 50);
  ```
- Daha iyi: zaten mevcut olan `getPostsSchema` (`post.validator.ts:68`) Zod
  şemasını `validate()` ile public posts/haberler rotalarına bağla. Bu aynı
  edge-case'i merkezi olarak çözer.
- `posts.public.ts`, `haberler.public.ts`, `admin-posts.ts` (liste) hepsinde uygula.

**Test:** `?limit=-5`, `?page=-1`, `?limit=0` → 400 veya güvenli varsayılan,
500 yok.

---

### 5. Görüntülenme sayısı eksik sayılıyor

**Sorun:** `posts.public.ts` detay handler'ı cache hit durumunda
`incrementViewCount`'tan ÖNCE `return` ediyor. Detay 300 sn cache'lendiği için
view ancak ~5 dakikada bir artıyor; ayrıca cache'lenen gövde eski viewCount taşıyor.

**Çözüm (seçeneklerden biri):**
- **A (basit):** `incrementViewCount(postId)` çağrısını cache kontrolünden ÖNCE,
  her istekte çalışacak şekilde taşı. viewCount yine de cache TTL'i boyunca eski
  görünür ama sayım doğru olur.
- **B (önerilen):** View sayımını cache'lenen gövdeden ayır. viewCount'u yanıt
  gövdesinden çıkar ya da gerçek zamanlı say; artışı async/fire-and-forget tut.
- **C (ölçek):** Yüksek trafikte her görüntülemede DB write yerine bellek/Redis'te
  topla, periyodik flush et.
- Aynı durum `haberler.public.ts` için de geçerli — birlikte düzelt.

**Test:** Aynı postu 3 kez çek → viewCount 3 artmalı (cache hit olsa bile).

---

### 6. Admin mekan değişiklikleri cache nedeniyle görünmüyor

**Sorun:** `touristic-places.ts` create/update/delete sonrası public cache
(`places:list:*`, `places:detail:*`) invalidate edilmiyor; değişiklik 5–10 dk gizli
kalıyor.

**Çözüm:**
- `posts.service.ts`'teki `invalidatePostCaches` benzeri bir
  `invalidatePlaceCaches(id?)` yardımcı fonksiyonu oluştur:
  ```ts
  appCache.invalidatePattern(/^places:/);
  if (id) appCache.delete(`places:detail:${id}`);
  ```
- create/update/delete sonrası çağır.

**Test:** Bir mekanı PATCH et, hemen `GET /v1/places/:id` → güncel veri gelmeli.

---

### 7. JWT secret tutarsızlığı + boot doğrulaması

**Sorun:** `admin-auth.ts` `JWT_SECRET || 'change-me-...'` fallback'i ile imzalıyor;
`auth.ts` ise `process.env.JWT_SECRET!` ile doğruluyor. `JWT_SECRET` set değilse
admin login token üretir ama `/v1/admin/*` rotaları doğrulayamaz (401).
`validateJwtSecrets()` mevcut ama hiç çağrılmıyor.

**Çözüm:**
- Tek bir secret kaynağı kullan: ortak bir `config` modülünden okunan tek
  `JWT_SECRET` değerini hem imzalama hem doğrulamada kullan. Hardcoded fallback'i kaldır.
- `index.ts` başlangıcında (server.listen öncesi) `validateJwtSecrets()` çağır;
  eksik/zayıf secret varsa süreç fail-fast ile çıksın.
- `JWT_REFRESH_SECRET` şu an kullanılmıyorsa `validateJwtSecrets` içindeki ilgili
  zorunluluğu ya kaldır ya da gerçekten kullan (bkz. #11 ölü kod).

**Test:** `JWT_SECRET` boşken server'ın açılışta hata verip durduğunu doğrula.

---

### 8. `requireAdmin` ile `requireModerator` özdeş

**Sorun:** İkisi de `admin` VEYA `moderator` izni veriyor; gerçek bir admin-only
kapı yok. Ayrıca login akışı her zaman tek `role:'admin'` kullanıcıya çözümlendiği
için `moderator` rolü pratikte erişilemez.

**Çözüm:**
- Eğer rol ayrımı gerekiyorsa: `requireAdmin` yalnızca `role === 'admin'` kabul
  edecek şekilde daralt; admin-only işlemleri (örn. silme) buna bağla.
- Eğer rol ayrımı gerekmiyorsa (tek admin modeli): `moderator` rolünü ve fazlalık
  middleware'i kaldırıp tek bir `requireAdmin` bırak — yanıltıcı isimlendirmeyi gider.
- Karar verilmeli (ürün gereksinimi): çok kullanıcılı/moderatörlü panel olacak mı?

---

### 9. 500 hatalarında iç mesaj sızıntısı

**Sorun:** `errorHandler.ts` beklenmeyen hatalarda `err.message`'i doğrudan client'a
döndürüyor (Prisma constraint adları vb. sızabilir).

**Çözüm:**
- `statusCode >= 500` ve `err.statusCode` tanımsız olan (beklenmeyen) hatalarda
  client'a generic mesaj döndür ("Sunucu hatası"), gerçek mesajı sadece sunucu
  log'una yaz.
- `createError` ile üretilen bilinçli hatalarda mevcut davranış korunur.

---

## 🟡 Düşük Öncelik / Hijyen

### 10. Çeşitli iyileştirmeler
- **Cache FIFO ≠ LRU:** `cache.ts` `get()` recency güncellemiyor. Gerçek LRU için
  erişimde anahtarı sona taşı (`Map.delete` + `set`), ya da yorum/isimlendirmeyi
  "FIFO/TTL cache" olarak düzelt. Çok-instance senaryoda Redis'e geç.
- **Ölü Prisma pool config:** `prisma.ts:36` `__internal.engine` bloğu gerçek bir
  Prisma seçeneği değil; pool ayarı connection string'e taşınmalı
  (`?connection_limit=10&pool_timeout=20`). `@ts-ignore` ve etkisiz env'leri temizle.
- **Express tip uyumsuzluğu:** `@types/express@5` ama `express@4`. Ya `@types/express@^4`'e
  düş ya da Express 5'e yükselt. Express 5'e geçilirse `validate.ts:19`'daki
  `req.query` yeniden-atama hata verir — düzeltilmeli.
- **`/health/detailed` bilgi ifşası:** uptime/cache istatistiklerini auth arkasına
  al veya kaldır.
- **`createMany skipDuplicates`** (`notifications.ts:142`) etkisiz — ilgili unique
  constraint yok. Ya constraint ekle ya da yanlış beklentiyi gider.
- **`NODE_ENV` varsayılanı:** set edilmezse dev davranışı aktif olur
  (`hash-password` açık, CORS tüm origin'lere açık). Üretim deploy'unda
  `NODE_ENV=production` zorunlu kılınmalı.

### 11. Ölü / bağlanmamış kod temizliği
Aşağıdakiler hiçbir yerde import edilmiyor. Karar: **sil** ya da gerçekten **bağla**.
- `middleware/sanitize.ts` (XSS sanitizer) — şu an admin post `title`/`content` ham
  saklanıyor. Eğer admin paneli güvenilir değilse bağlanmalı; değilse sil.
- `middleware/upload.ts` (multer) — upload rotası yok. **Not:** `multer@1.4.5-lts.1`
  bilinen CVE'ler taşıyor; kullanılmıyorsa bağımlılığı kaldır.
- `utils/sms.ts`, `utils/crypto.ts`, `utils/notifications.ts` — kullanılmıyor.
- `validators/auth|comment|profile.validator.ts` — kullanılmıyor.
- `auth.ts`: `blacklistToken`, `isTokenBlacklisted`, `optionalAuth` — çağrılmıyor
  (blacklist kullanılırsa sınırsız büyüyen in-memory Set; logout rotası da yok).
- `jobs/cleanup.ts`: hiç yazılmayan `verification_codes`/`refresh_tokens` tablolarını
  temizliyor; `vacuumAnalyze()`/`getDatabaseStats()` ölü.
- `Comment`/`PostLike`/`CommentLike` tabloları ve `commentCount` var ama yorum/beğeni
  oluşturma endpoint'i yok → sayılar hep 0, `GET /posts/:id/comments` hep boş.
- **Genel karar gerekli:** Bu backend sosyal özellikli mi olacak (yorum/beğeni/SMS
  auth) yoksa salt-okunur bilgi uygulaması mı kalacak? Buna göre ya ilgili rotalar
  yazılmalı ya da şema + ölü modüller sadeleştirilmeli.
- **Stale dosya:** `prisma/dev.db` (SQLite) postgres şemasıyla uyumsuz; repodan
  kaldırılmalı / `.gitignore`'a eklenmeli.

---

## Önerilen Uygulama Sırası

1. **#1** Turistik mekan JSON serileştirme (özellik tamamen kırık).
2. **#2** `instanceof` sırası + **#3** login rate limiting.
3. **#4** Public sayfalama negatif değer koruması (mevcut `getPostsSchema`'yı bağla).
4. **#7** `validateJwtSecrets()` boot çağrısı + tek secret kaynağı.
5. **#6** Mekan cache invalidasyonu + **#5** view sayımı kararı.
6. **#9** Hata mesajı sızıntısı.
7. **#8** Rol modeli kararı.
8. **#10–#11** Hijyen ve ölü kod temizliği (ürün kapsamı netleştikten sonra).

## Test / Doğrulama Notları
- Her madde için yukarıdaki "Test" adımlarını manuel veya otomatik koş.
- Mümkünse kritik rotalar için (auth, posts list, places CRUD) entegrasyon testleri
  ekle — şu an hiç test yok.
- Düzeltmeler sonrası `npm run build` (tsc) temiz geçmeli; `@ts-ignore` azaltılmalı.
