import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "../../../components/AppHeader";
import { PageFooter } from "../../../components/chrome";
import AdSlot from "../../../components/AdSlot";
import { SITE_URL, api } from "../../../lib/site";
import { formatArticleDate, readingMinutes } from "../../../lib/blog";

export const runtime = "edge";
export const dynamic = "force-dynamic";

async function fetchArticle(slug) {
  return api(`/api/web/blog/${encodeURIComponent(slug)}`);
}

function hostLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch (e) {
    return "";
  }
}

export async function generateMetadata({ params }) {
  let payload = null;
  try {
    payload = await fetchArticle(params.slug);
  } catch (e) {
    payload = null;
  }
  const article = payload?.article;
  if (!article) {
    return { title: "Article not found", robots: { index: false } };
  }
  const title = article.seo_title || `${article.title} | ${article.category}`;
  const description = article.seo_description || article.excerpt || undefined;
  const keywords = Array.isArray(article.seo_keywords)
    ? article.seo_keywords.filter(Boolean)
    : undefined;
  return {
    title,
    description,
    keywords,
    alternates: { canonical: `${SITE_URL}/blog/${article.slug}` },
    openGraph: {
      title: article.title,
      description,
      type: "article",
      locale: "ar_EG",
      siteName: "MediSwitch",
      publishedTime: article.published_at,
      modifiedTime: article.updated_at || article.published_at,
      section: article.category || undefined,
      images: article.image_url
        ? [{ url: article.image_url, alt: article.image_alt || article.title }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description,
      images: article.image_url ? [article.image_url] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }) {
  const payload = await fetchArticle(params.slug);
  const article = payload?.article;
  if (!article) notFound();

  const related = Array.isArray(payload.related) ? payload.related : [];
  const externalLinks = Array.isArray(article.external_links)
    ? article.external_links.filter((link) => link && /^https?:\/\//.test(link.url || ""))
    : [];
  const publishedLabel = formatArticleDate(article.published_at);
  const minutes = readingMinutes(article.content_text);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.excerpt || article.seo_description || undefined,
    inLanguage: "ar",
    datePublished: article.published_at,
    dateModified: article.updated_at || article.published_at,
    mainEntityOfPage: `${SITE_URL}/blog/${article.slug}`,
    articleSection: article.category || undefined,
    keywords: Array.isArray(article.seo_keywords)
      ? article.seo_keywords.filter(Boolean).join(", ")
      : undefined,
    image: article.image_url ? [article.image_url] : undefined,
    author: { "@type": "Organization", name: "MediSwitch", url: SITE_URL },
    publisher: {
      "@type": "Organization",
      name: "MediSwitch",
      logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png` },
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <AppHeader />
      <article className="article">
        <div className="crumb">
          <Link href="/blog">المدونة الطبية</Link>
          {article.category ? ` / ${article.category}` : ""}
        </div>
        <h1>{article.title}</h1>
        <div className="article-meta">
          <time dateTime={article.published_at}>{publishedLabel}</time>
          <span aria-hidden="true">·</span>
          <span>قراءة {minutes} د</span>
        </div>

        {article.image_url ? (
          <figure className="article-hero">
            <img
              src={article.image_url}
              alt={article.image_alt || article.title}
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
            />
          </figure>
        ) : null}

        {article.excerpt ? <p className="article-lead">{article.excerpt}</p> : null}

        <AdSlot placement="articleTop" />

        <div
          className="article-body"
          dir="rtl"
          dangerouslySetInnerHTML={{ __html: article.content_html }}
        />

        {externalLinks.length ? (
          <section className="article-links" dir="rtl" aria-label="مصادر خارجية">
            <h3>مصادر وروابط خارجية</h3>
            <ul>
              {externalLinks.map((link) => (
                <li key={link.url}>
                  <a href={link.url} target="_blank" rel="noopener noreferrer">
                    {link.title || hostLabel(link.url)}
                  </a>
                  {link.title ? (
                    <span className="article-link-host">{hostLabel(link.url)}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <aside className="article-cta" dir="rtl">
          <div className="article-cta-label">MediSwitch</div>
          <p>
            {article.cta ||
              "استشر طبيبك المختص لتقييم حالتك واختيار الخطة العلاجية المناسبة."}
          </p>
          <Link href="/search" className="article-cta-btn">
            ابحث عن دوائك وقارن الأسعار ←
          </Link>
        </aside>

        <div className="disclaimer" dir="rtl" style={{ margin: "16px 0 0" }}>
          ⚕️ المحتوى تعليمي معلوماتي ولا يُغني عن استشارة الطبيب أو الصيدلي.
        </div>

        <AdSlot placement="articleBottom" />

        {related.length ? (
          <section className="related" dir="rtl" aria-label="مقالات ذات صلة">
            <h2 className="related-title">مقالات ذات صلة</h2>
            <div className="related-grid">
              {related.map((item) => (
                <Link key={item.slug} href={`/blog/${item.slug}`} className="blog-card related-card">
                  <div className="blog-meta">
                    {item.category ? <span className="blog-tag">{item.category}</span> : <span />}
                    <time className="blog-date" dateTime={item.published_at}>
                      {formatArticleDate(item.published_at)}
                    </time>
                  </div>
                  <div className="blog-title" style={{ fontFamily: "Cairo, sans-serif" }}>
                    {item.title}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </article>
      <PageFooter />
    </>
  );
}
