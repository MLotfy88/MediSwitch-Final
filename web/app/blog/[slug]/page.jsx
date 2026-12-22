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
      <main className="container" style={{ padding: "26px 16px", maxWidth: 760 }}>
        <div style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: 6 }}>
          <Link href="/blog">المدونة الطبية</Link> / {post.date}
        </div>
        <h1 style={{ fontSize: 26, marginBottom: 12 }}>{post.title}</h1>
        {post.body.map((paragraph, index) => (
          <p key={index} style={{ marginBottom: 14, fontSize: 16 }}>
            {paragraph}
          </p>
        ))}
        <AdSlot slot="5678901234" />
        <div className="disclaimer">
          ⚕️ المحتوى تعليمي معلوماتي ولا يُغني عن استشارة الطبيب أو الصيدلي.
        </div>
        <div style={{ marginTop: 18 }}>
          <Link href="/" className="card" style={{ display: "block" }}>
            <div className="name">ابحث عن سعر أي دواء أو بدائله ←</div>
          </Link>
        </div>
      </main>
      <PageFooter />
    </>
  );
}
