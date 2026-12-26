# MediSwitch Web (SEO Site)

نسخة ويب من MediSwitch بنفس هوية التصميم، مبنية للـSEO من الأساس:
كل صفحة دواء Server-Rendered مع Meta/JSON-LD/Sitemap كاملة.

## الصفحات
- `/` الرئيسية (آخر تحديثات الأسعار + الأكثر استخدامًا + بحث)
- `/drug/[id]` صفحة الدواء (السعر الحالي/القديم/تاريخ التحديث + البدائل + JSON-LD)
- `/search?q=` نتائج البحث (noindex)
- `/blog` + `/blog/[slug]` المدونة الطبية
- `/sitemap.xml` (كل الأدوية) + `/robots.txt`

## البيانات
تُقرأ مباشرة من Cloudflare Worker API (`/api/web/*`) الذي يستعلم D1 —
نفس قاعدة البيانات التي يعمل عليها التطبيق، فلا مزامنة يدوية.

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
npx wrangler pages project create mediswitch-web --production-branch main
npx wrangler pages deploy .vercel/output/static --project-name mediswitch-web
```

## متغيرات البيئة (تُضبط في إعدادات Pages)
- `NEXT_PUBLIC_API_BASE` = https://mediswitch-api.m-m-lotfy-88.workers.dev
- `NEXT_PUBLIC_SITE_URL` = دومين الموقع النهائي
- `NEXT_PUBLIC_ADSENSE_CLIENT` = ca-pub-9205645408617227 (افتراضي داخل الكود؛ يمكن تجاوزه من إعدادات Pages)
- `NEXT_PUBLIC_ADSENSE_SLOT_*` = أرقام الوحدات الإعلانية من AdSense (اختياري — بدونها تعمل الإعلانات التلقائية Auto ads وإعلانات المعاينة من Google فقط، ولا يرسم الموقع أي كروت أو مساحات إعلانية من عنده)
- **إعدادات الإعلانات تُقرأ من نفس لوحة تحكم التطبيق** (`/api/config`): سكربت AdSense لا يُحمَّل أصلًا إلا لو `ads_master_enabled=true` و `banner_enabled=true`، والوحدات اليدوية تحترم مفاتيح `ad_placement_*`. لو الإعلانات متقفلة من اللوحة، الويب يختفي منه الإعلان خلال ثوانٍ (كاش 15 ثانية على الحافة). ولو `banner_test_mode=true` تُطلب إعلانات Google التجريبية للوحدات اليدوية عبر `data-adtest="on"` (تظهر كلوحة إعلان حقيقية من Google).
- `web/public/ads.txt` يحتوي على ناشر AdSense `pub-9205645408617227`
