import { SITE_NAME, SITE_URL } from "./site";

/**
 * Shared SEO helpers: absolute URLs, Open Graph / Twitter card builders,
 * breadcrumb structured data and text truncation for meta descriptions.
 */

export const OG_IMAGE = {
  url: `${SITE_URL}/og-image.png`,
  width: 1200,
  height: 630,
  alt: "MediSwitch — أسعار الأدوية في مصر وبدائل الدواء",
};

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export function absoluteUrl(path = "/") {
  if (!path) return SITE_URL;
  const value = String(path);
  if (/^https?:\/\//i.test(value)) return value;
  return `${SITE_URL}${value.startsWith("/") ? "" : "/"}${value}`;
}

export function truncateText(text, max = 158) {
  const clean = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Cut a long name on a word boundary for use inside a <title>. Google
 * truncates titles around ~600px, so Latin-heavy packaging names
 * ("Ringer lactate (compound sodium lactate) (el nasr) i.v. inf. ...")
 * must be shortened instead of being cut mid-render by the SERP.
 */
export function truncateOnWord(text, max = 55) {
  const clean = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > (max - 1) * 0.5 ? cut.slice(0, lastSpace) : cut;
  return `${base.trimEnd()}…`;
}

export function pageOpenGraph({
  title,
  description,
  path = "/",
  type = "website",
  images,
  ...rest
}) {
  return {
    title,
    description,
    url: absoluteUrl(path),
    siteName: SITE_NAME,
    locale: "ar_EG",
    type,
    images: images && images.length ? images : [OG_IMAGE],
    ...rest,
  };
}

export function pageTwitter({ title, description, images } = {}) {
  return {
    card: "summary_large_image",
    title,
    description,
    images: images && images.length ? images : [OG_IMAGE.url],
  };
}

export function breadcrumbJsonLd(items) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${absoluteUrl(items[items.length - 1]?.path || "/")}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** Publisher / author node reused by Article schema. */
export function organizationRef() {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/icon-512.png"),
      width: 512,
      height: 512,
    },
  };
}

/**
 * Site-wide Organization + WebSite (with SearchAction) structured data.
 * Rendered once in the root layout.
 */
export const SITE_JSONLD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: SITE_NAME,
      alternateName: "ميدي سويتش (MediSwitch Egypt)",
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl("/icon-512.png"),
        width: 512,
        height: 512,
      },
      description:
        "MediSwitch منصة مجانية لمعرفة سعر الدواء في مصر وبدائل الدواء الأرخص بنفس المادة الفعالة، مع حاسبة جرعات وفاحص تفاعلات دوائية ومدونة طبية.",
    },
    {
      "@type": "WebSite",
      "@id": WEBSITE_ID,
      name: SITE_NAME,
      alternateName: "ميدي سويتش",
      url: SITE_URL,
      inLanguage: "ar",
      publisher: { "@id": ORGANIZATION_ID },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};
