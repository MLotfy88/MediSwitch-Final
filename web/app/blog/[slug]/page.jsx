import Link from "next/link";
import { notFound } from "next/navigation";
import { getPost, posts } from "../../../lib/posts";
import AppHeader from "../../../components/AppHeader";
import { PageFooter } from "../../../components/chrome";
import AdSlot from "../../../components/AdSlot";
import { SITE_URL } from "../../../lib/site";

export const runtime = "edge";

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }) {
  const post = getPost(params.slug);
  if (!post) return { title: "المقال غير موجود" };
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `${SITE_URL}/blog/${post.slug}` },
    openGraph: { title: post.title, description: post.excerpt, type: "article" },
  };
}

export default async function BlogPostPage({ params }) {
  const post = getPost(params.slug);
  if (!post) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    datePublished: post.date,
    inLanguage: "ar",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <AppHeader />
      <article className="article">
        <div className="crumb">
          <Link href="/blog">المدونة الطبية</Link> / {post.date}
        </div>
        <h1>{post.title}</h1>
        {post.body.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
        <div className="disclaimer" style={{ margin: "14px 0" }}>
          ⚕️ المحتوى تعليمي معلوماتي ولا يُغني عن استشارة الطبيب أو الصيدلي.
        </div>
        <Link
          href="/search"
          className="drug-card-modern"
          style={{ display: "block", marginBottom: 8 }}
        >
          <div className="title" style={{ fontFamily: "Cairo, sans-serif" }}>
            ابحث عن سعر أي دواء أو بدائله ←
          </div>
        </Link>
      </article>
      <AdSlot placement="drugDetailsBottom" />
      <PageFooter />
    </>
  );
}
