# MediSwitch Web (SEO Site)

نسخة ويب من MediSwitch بنفس هوية التصميم، مبنية للـSEO من الأساس:
الصفحات العامة كلها pre-rendered إلى HTML ثابت مع Meta/JSON-LD/Sitemap كاملة.

## الصفحات
- `/` الرئيسية (آخر تحديثات الأسعار + الأكثر استخدامًا + بحث)
- `/drug/[id]` صفحة الدواء (السعر الحالي/القديم/تاريخ التحديث + البدائل + JSON-LD)
- `/search?q=` نتائج البحث (noindex)
- `/blog` + `/blog/[slug]` المدونة الطبية
- `/sitemap.xml` (كل الأدوية) + `/robots.txt`

## البيانات
الصفحات العامة تقرأ snapshots ثابتة من `web/public/data/**` و `web/public/content/**`
(تُبنى من `assets/meds.csv` وقت النشر) عبر Pages `ASSETS` binding — صفر قراءات D1
وزيرو استدعاءات للـworker API. البحث بالاستعلام فقط هو الذي يستدعي `/api/web/search`.

## التشغيل المحلي
```bash
cd web
npm install
npm run dev
```

## النشر على Cloudflare Pages
```bash
cd web
npm install
npm run build:pages          # ينتج .vercel/output/static
cd ..
node scripts/prerender_pages.mjs   # يحفظ كل الصفحات العامة في static/prerender
cd web
npx wrangler pages project create mediswitch-web --production-branch main
npx wrangler pages deploy .vercel/output/static --project-name mediswitch-web
```

`scripts/prerender_pages.mjs` يشغّل نسخة Next.js إنتاجية محليًا مع سيرفر ثابت
صغير لملفات `web/public` (بدون أي اتصال بالـworker أو D1)، يجمع HTML لكل صفحة
عامة (الرئيسية، الأدوية، الدليل، المدونة، الأسئلة، الصفحات الثابتة، وصفحات
القوائم المرقمة)، يضغطه gzip، ويخزنه في chunks ثنائية + index shards تحت
`.vercel/output/static/prerender`. الـPages Function (`web/worker/entry.js` +
`web/worker/prerender.js`) يقدّم الصفحة من الأرشيف + Cache API بدون تشغيل React
SSR، فيبقى الاستهلاك داخل حد Free plan (10ms CPU). أي مسار غير موجود في الأرشيف
(مثل `/search?q=...` أو الروابط غير الصحيحة) يرجع لمسار SSR القديم مع الكاش.

## متغيرات البيئة (تُضبط في إعدادات Pages)
- `NEXT_PUBLIC_API_BASE` = https://mediswitch-api.m-m-lotfy-88.workers.dev
- `NEXT_PUBLIC_SITE_URL` = دومين الموقع النهائي
- `NEXT_PUBLIC_ADSENSE_CLIENT` = ca-pub-9205645408617227 (افتراضي داخل الكود؛ يمكن تجاوزه من إعدادات Pages)
- **الإعلانات Auto ads فقط** (لا توجد وحدات `<ins>` يدوية ولا مفاتيح `NEXT_PUBLIC_ADSENSE_SLOT_*`):
  الصفحات المُعدّة مسبقًا لا تحتوي أي قرار إعلاني، ومكوّن العميل `AutoAds` يسأل
  `/api/ad-config` (كاش 15 ثانية على الحافة + fallback snapshot + seed وقت البناء)
  ويحمّل سكربت AdSense فقط لو `ads_master_enabled=true` و `banner_enabled=true`.
  لو الإعلانات متقفلة من لوحة التحكم يتوقف تحميل السكربت خلال ثوانٍ بدون إعادة نشر.
  `banner_test_mode` و `ad_placement_*` خاصة بالوحدات اليدوية في التطبيق فقط.
- `web/public/ads.txt` يحتوي على ناشر AdSense `pub-9205645408617227`
