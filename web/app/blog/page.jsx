import Link from "next/link";
import { posts } from "../../lib/posts";
import AppHeader from "../../components/AppHeader";
import { PageFooter } from "../../components/chrome";
import AdSlot from "../../components/AdSlot";
import { SITE_URL } from "../../lib/site";
import { BookOpenIcon } from "../../components/Icons";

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
      <div className="section-head" style={{ paddingTop: 18, marginBottom: 14 }}>
        <span className="icon-tile tone-green">
          <BookOpenIcon size={20} />
        </span>
        <div className="titles">
          <h1 style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2 }}>Medical Blog</h1>
          <p>Focused, practical guides (Arabic)</p>
        </div>
      </div>
      <section className="cards-col">
        {posts.map((post) => (
          <Link key={post.slug} href={`/blog/${post.slug}`} className="blog-card" dir="rtl">
            <div className="blog-title" style={{ fontFamily: "Cairo, sans-serif" }}>
              {post.title}
            </div>
            <div className="blog-excerpt" style={{ fontFamily: "Cairo, sans-serif" }}>
              {post.excerpt}
            </div>
            <div className="blog-date">{post.date}</div>
          </Link>
        ))}
      </section>
      <AdSlot placement="homeBottom" />
      <PageFooter />
    </>
  );
}
