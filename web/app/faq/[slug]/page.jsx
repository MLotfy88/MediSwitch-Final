import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "../../../components/AppHeader";
import { PageFooter } from "../../../components/chrome";
import AdSlot from "../../../components/AdSlot";
import JsonLd from "../../../components/JsonLd";
import { api } from "../../../lib/site";
import {
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
  truncateText,
} from "../../../lib/seo";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function stripHtml(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatUpdated(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(date);
  } catch {
    return String(value).slice(0, 10);
  }
}

function fetchFaq(slug) {
  if (!SLUG_RE.test(String(slug || ""))) return Promise.resolve(null);
  return api(`/api/web/faq/${encodeURIComponent(slug)}`);
}

export async function generateMetadata({ params }) {
  try {
    const payload = await fetchFaq(params.slug);
    const faq = payload?.faq;
    if (!faq) {
      return { title: "السؤال غير موجود", robots: { index: false, follow: true } };
    }
    const answer = faq.answer_text || stripHtml(faq.answer_html);
    const description = truncateText(answer, 158);
    const path = `/faq/${faq.faq_id}`;
    const keywords = [
      faq.question,
      faq.category ? `أسئلة شائعة ${faq.category}` : null,
      faq.category || null,
      "أسئلة طبية شائعة",
      "استشارة طبية",
      "MediSwitch",
    ].filter(Boolean);

    return {
      title: faq.question,
      description,
      keywords: Array.from(new Set(keywords)),
      alternates: { canonical: absoluteUrl(path) },
      openGraph: pageOpenGraph({
        title: faq.question,
        description,
        path,
        type: "article",
      }),
      twitter: pageTwitter({ title: faq.question, description }),
    };
  } catch {
    return { title: "الأسئلة الشائعة" };
  }
}

export default async function FaqDetailPage({ params }) {
  let payload = null;
  let loadError = null;
  try {
    payload = await fetchFaq(params.slug);
  } catch (error) {
    loadError = String(error);
  }
  if (!payload && !loadError) notFound();

  if (loadError || !payload?.faq) {
    return (
      <>
        <AppHeader />
        <div className="faq-detail" dir="rtl" lang="ar">
          <div className="error-box">
            <strong>تعذر تحميل السؤال.</strong> {loadError}
            <div style={{ marginTop: 8 }}>
              <Link href={`/faq/${encodeURIComponent(params.slug || "")}`}>إعادة المحاولة</Link>{" "}
              · <Link href="/faq">كل الأسئلة الشائعة</Link>
            </div>
          </div>
        </div>
        <PageFooter />
      </>
    );
  }

  const { faq, related: rawRelated } = payload;
  const related = Array.isArray(rawRelated) ? rawRelated : [];
  const answerText = faq.answer_text || stripHtml(faq.answer_html) || faq.question;
  const path = `/faq/${faq.faq_id}`;
  const url = absoluteUrl(path);
  const updatedLabel = formatUpdated(faq.updated_at);
  const updatedIso = /^\d{4}-\d{2}-\d{2}/.test(String(faq.updated_at || ""))
    ? String(faq.updated_at)
    : null;
  const categoryHref = faq.category
    ? `/faq?category=${encodeURIComponent(faq.category)}`
    : "/faq";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: faq.question,
        description: truncateText(answerText, 300),
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        ...(updatedIso ? { dateModified: updatedIso } : {}),
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        inLanguage: "ar",
        mainEntity: [
          {
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: answerText,
            },
          },
        ],
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "الأسئلة الشائعة", path: "/faq" },
        { name: faq.question, path },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AppHeader />
      <main className="faq-detail" dir="rtl" lang="ar">
        <nav className="crumb" aria-label="مسار التصفح">
          <Link href="/">الرئيسية</Link>
          <span aria-hidden="true">/</span>
          <Link href="/faq">الأسئلة الشائعة</Link>
          <span aria-hidden="true">/</span>
          <span>{faq.category || "سؤال طبي"}</span>
        </nav>

        <h1>{faq.question}</h1>

        <div className="faq-detail-meta">
          {faq.category ? (
            <Link href={categoryHref} className="blog-tag">
              {faq.category}
            </Link>
          ) : null}
          {updatedLabel ? <span>آخر تحديث: {updatedLabel}</span> : null}
        </div>

        <AdSlot placement="faqTop" />

        <div
          className="faq-detail-answer"
          dangerouslySetInnerHTML={{ __html: faq.answer_html || `<p>${answerText}</p>` }}
        />

        <div className="faq-tools">
          <span className="faq-tools-label">أدوات مرتبطة:</span>
          <Link href="/search">ابحث عن دواء وسعره</Link>
          <Link href="/calculator">حاسبة الجرعات</Link>
          <Link href="/interactions">فاحص التفاعلات الدوائية</Link>
        </div>

        <div className="disclaimer">
          ⚕️ المحتوى تعليمي معلوماتي ولا يُغني عن استشارة الطبيب أو الصيدلي.
        </div>

        <AdSlot placement="faqBottom" />

        {related.length ? (
          <section className="faq-related" aria-labelledby="faq-related-title">
            <h2 id="faq-related-title">
              أسئلة شائعة أخرى{faq.category ? ` عن ${faq.category}` : ""}
            </h2>
            <div className="faq-related-list">
              {related.map((item) => (
                <Link
                  key={item.faq_id}
                  href={`/faq/${item.faq_id}`}
                  className="faq-related-link"
                >
                  {item.question}
                </Link>
              ))}
            </div>
            <Link href={categoryHref} className="faq-related-more">
              تصفح كل أسئلة {faq.category || "التخصص"} ←
            </Link>
          </section>
        ) : null}

        <div className="faq-detail-back">
          <Link href="/faq">← العودة إلى كل الأسئلة الشائعة</Link>
        </div>
      </main>
      <PageFooter />
    </>
  );
}
