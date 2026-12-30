# MediSwitch — Store Publishing & AdMob Guide

Goal: publish the Android app (`com.mediswitch.app`) on a **free AdMob-supported
store**, link it in AdMob, then resubmit the AdMob account for review.

AdMob-supported Android stores (per Google's "Link your app to an app store"):
Google Play, **Amazon Appstore, OPPO App Market, Samsung Galaxy Store,
VIVO App Store, Xiaomi GetApps**.

## 1. Store status (verified 2026-12-30)

| Store | Cost | Notes |
|---|---|---|
| Samsung Galaxy Store | Free | Free apps publish after basic Seller Portal registration; "Commercial Seller Status" only for PAID apps. Biggest user base in Egypt. **Primary target.** |
| OPPO App Market | Free | International portal: developers.oppomobile.com — free developer registration. |
| Xiaomi GetApps | Free | Global developer portal (devs.mi.com / devs.mi.com/common) — was unreachable from our network; check in browser. |
| VIVO App Store | Free | developers.vivo.com — was unreachable from our network; check in browser. |
| Amazon Appstore | Free | Free + instant registration, but the store now serves Fire TV / Fire tablets only (Android phone appstore discontinued 2025). Near-zero reach in Egypt; still valid for AdMob linking if needed. |
| APKPure / Aptoide / F-Droid | Free | **Not AdMob-supported** — apps listed ONLY there "can't be reviewed and will receive limited ad serving". |

## 2. Samsung Galaxy Store (do this first)

1. Create a Samsung account (any email works for free apps; a private/company
   domain email only matters later for paid apps).
2. Register at <https://seller.samsungapps.com> → Sign Up Now → complete the
   seller profile (country = Egypt; this cannot be changed later — set the
   Samsung account country correctly first).
3. Choose **"Add Free Application"** (no commercial seller status needed).
4. Register the app:
   - Binary: the signed release APK (workflow artifact `Build Signed Flutter
     Android APK`, applicationId `com.mediswitch.app`).
   - Package name must be exactly `com.mediswitch.app` (used by the AdMob
     readiness review).
   - Listing data: copy from §4 below.
   - Countries: at minimum Egypt (+ Arab region as desired).
   - Content rating + health disclaimer: the app shows a medical disclaimer at
     the bottom of the home screen.
5. Submit → Samsung review usually takes 1–7 days.

## 3. After the listing is live: link in AdMob

1. AdMob → Apps → (your app) → App settings → App stores → **Add store**.
2. Since the app is not on Google Play, use the **"Apps listed in other
   Android stores only (not in Google Play)"** path:
   - Select the store (e.g. Samsung Galaxy Store).
   - Enter package name `com.mediswitch.app` (case-sensitive, must match the
     store listing exactly).
   - Enter app name `MediSwitch`.
3. Wait 24–48h after the store listing goes live before linking (up to 1 week).
4. Complete the **app readiness requirements** (App must be publicly available,
   ads implemented correctly, store listing complete).
5. Request app review, then resubmit the **AdMob account** for review
   (AdMob help: "Resolve common onboarding issues" → "AdMob account wasn't
   approved" → Fix and resubmit). Before resubmitting verify in AdMob:
   - Policy center shows no unresolved issues.
   - Identity / payment address / phone number are accurate.

## 4. Store listing copy (paste-ready)

**App name:** MediSwitch — أسعار الأدوية في مصر

**Short description (≤80 chars, AR):**
أسعار الأدوية المصرية يومياً، البدائل الأرخص، فاحص التفاعلات وحاسبة الجرعات.

**Short description (EN):**
Daily Egyptian medicine prices, cheaper alternatives, interaction checker.

**Full description (AR):**

```
MediSwitch — دليلك اليومي لأسعار الأدوية في مصر

اعرف سعر أي دواء في مصر من قاعدة بيانات تضم أكثر من 27,000 دواء تتجدد يومياً،
مع بدائل الدواء الأرخص بنفس المادة الفعالة.

المميزات:
• أسعار الأدوية المحدثة يومياً من المصادر الرسمية (هيئة الدواء المصرية)
• بدائل الدواء: مقارنة الأسعار بين الشركات بنفس المادة الفعالة
• فاحص التفاعلات الدوائية: تحقق من تعارض الأدوية قبل الاستخدام
• حاسبة الجرعات للأطفال حسب الوزن
• تفاعلات الدواء مع الطعام والمكونات عالية الخطورة
• بحث سريع بالاسم التجاري أو المادة الفعالة
• المفضلة وسجل البحث بدون تسجيل حساب — بياناتك على جهازك فقط

بيانات الأسعار تُجمَع من الكتالوجات العامة وتحديثات هيئة الدواء المصرية وتُراجع
باستمرار، لكنها تظل إرشادية فقط ولا تغني عن استشارة الطبيب أو الصيدلي.
السعر النهائي هو المعروض في الصيدلية.

سياسة الخصوصية: https://mediswitch-web.pages.dev/privacy
الموقع: https://mediswitch-web.pages.dev
```

**Screenshots checklist (phone, 1080×1920+):** home, a drug details page with
price + alternatives, interaction checker, dosage calculator, search results.
Use the dark theme (app default).

**Privacy policy URL:** `https://mediswitch-web.pages.dev/privacy`
(already documents the app package + AdMob advertising-ID disclosure).

**Data safety / content rating answers (consistent across stores):**
- Does the app collect user data? No account, no personal data; app-local
  storage only (favorites/history/settings). AdMob may process device
  advertising ID for ads (see privacy policy §AdMob).
- Health content: informational reference only, no diagnosis/treatment claims,
  in-app disclaimer shown.
- Target audience: general users + pharmacy professionals; not directed at
  children.

## 5. Reminders

- Keep using AdMob **test ad unit IDs** until the account is approved; never
  click your own live ads.
- One AdMob account only; don't create a second one.
- The app's `applicationId` must stay `com.mediswitch.app` on every store.
