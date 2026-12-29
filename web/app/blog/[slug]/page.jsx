import Link from "next/link";
import { notFound } from "next/navigation";
import AppHeader from "../../../components/AppHeader";
import { PageFooter } from "../../../components/chrome";
import AdSlot from "../../../components/AdSlot";
import JsonLd from "../../../components/JsonLd";
import { getBlogArticle } from "../../../lib/data";
import { formatArticleDate, readingMinutes } from "../../../lib/blog";
import {
  OG_IMAGE,
  ORGANIZATION_ID,
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbJsonLd,
  pageOpenGraph,
  pageTwitter,
  truncateOnWord,
  truncateText,
} from "../../../lib/seo";

export const runtime = "edge";
export const dynamic = "force-dynamic";

async function fetchArticle(slug) {
  // Static content snapshot first (zero D1); live API as fallback.
  return getBlogArticle(slug);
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
  // Some legacy articles have 100+ character titles (title + category);
  // trim on a word boundary so the SERP title stays readable.
  const rawTitle = article.seo_title || `${article.title}${article.category ? ` | ${article.category}` : ""}`;
  const title = truncateOnWord(rawTitle, 57);
  const description = truncateText(
    article.seo_description || article.excerpt || `اقرأ مقال ${article.title} على المدونة الطبية لـ MediSwitch.`,
    158,
  );
  const articleKeywords = Array.isArray(article.seo_keywords)
    ? article.seo_keywords.filter(Boolean)
    : [];
  const keywords = Array.from(
    new Set(
      [
        ...articleKeywords,
        article.title,
        article.category || null,
        "المدونة الطبية",
        "مقالات طبية",
        "أسعار الأدوية في مصر",
        "بدائل الأدوية",
      ].filter(Boolean),
    ),
  );
  const path = `/blog/${article.slug}`;
  const images = article.image_url
    ? [{ url: absoluteUrl(article.image_url), alt: article.image_alt || article.title }]
    : undefined;

  return {
    title,
    description,
    keywords,
    alternates: { canonical: absoluteUrl(path) },
    openGraph: pageOpenGraph({
      title: article.title,
      description,
      path,
      type: "article",
      images,
      publishedTime: article.published_at,
      modifiedTime: article.updated_at || article.published_at,
      section: article.category || undefined,
    }),
    twitter: pageTwitter({
      title: article.title,
      description,
      images: article.image_url ? [absoluteUrl(article.image_url)] : undefined,
    }),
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
  const url = absoluteUrl(`/blog/${article.slug}`);
  const publishedIso = article.published_at || null;
  const modifiedIso = article.updated_at || article.published_at || null;
  const imageUrl = article.image_url ? absoluteUrl(article.image_url) : null;
  const seoKeywords = Array.isArray(article.seo_keywords)
    ? article.seo_keywords.filter(Boolean)
    : [];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: article.title,
        description: article.excerpt || article.seo_description || undefined,
        inLanguage: "ar",
        ...(publishedIso ? { datePublished: publishedIso } : {}),
        ...(modifiedIso ? { dateModified: modifiedIso } : {}),
        mainEntityOfPage: { "@id": `${url}#webpage` },
        isPartOf: { "@id": WEBSITE_ID },
        articleSection: article.category || undefined,
        keywords: seoKeywords.length ? seoKeywords.join(", ") : undefined,
        // Google requires an image on Article; many legacy blog articles
        // have no image_url, so fall back to the site OG image.
        image: imageUrl || OG_IMAGE.url,
        url,
        author: { "@id": ORGANIZATION_ID },
        publisher: { "@id": ORGANIZATION_ID },
      },
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: article.title,
        description: truncateText(
          article.excerpt || article.seo_description || article.title,
          300,
        ),
        inLanguage: "ar",
        isPartOf: { "@id": WEBSITE_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        ...(publishedIso ? { datePublished: publishedIso } : {}),
        ...(modifiedIso ? { dateModified: modifiedIso } : {}),
        ...(imageUrl ? { primaryImageOfPage: { "@type": "ImageObject", url: imageUrl } } : {}),
      },
      breadcrumbJsonLd([
        { name: "الرئيسية", path: "/" },
        { name: "المدونة الطبية", path: "/blog" },
        { name: article.title, path: `/blog/${article.slug}` },
      ]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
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
