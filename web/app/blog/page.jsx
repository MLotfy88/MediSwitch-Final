import Link from "next/link";
import { posts } from "../../lib/posts";
import AppHeader from "../../components/AppHeader";
import { PageFooter } from "../../components/chrome";
import { SITE_URL } from "../../lib/site";

export const runtime = "edge";

export const metadata = {
  title: "المدونة الطبية — معلومات ونصائح مركزة",
  description:
    "مقالات طبية معلوماتية مركزة: البدائل الدوائية، فهم الأسعار، ونصائح عملية للاستخدام الآمن للأدوية في مصر.",
  alternates: { canonical: `${SITE_URL}/blog` },
};

export default function BlogPage() {
  return (
    <>
      <AppHeader />
      <main className="container" style={{ padding: "26px 16px" }}>
        <h1 style={{ fontSize: 26, marginBottom: 4 }}>المدونة الطبية</h1>
        <p style={{ color: "var(--muted-foreground)", marginBottom: 20 }}>
          معلومات طبية مركزة وموثوقة — بلا حشو وبلا وعود علاجية.
        </p>
        <div className="grid">
          {posts.map((post) => (
            <Link key={post.slug} href={`/blog/${post.slug}`} className="card">
              <div className="name">{post.title}</div>
              <div className="ar-name">{post.excerpt}</div>
              <div className="meta" style={{ marginTop: 8 }}>
                {post.date}
              </div>
            </Link>
          ))}
        </div>
      </main>
      <PageFooter />
    </>
  );
}
