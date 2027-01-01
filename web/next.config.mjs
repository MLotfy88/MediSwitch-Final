/** @type {import('next').NextConfig} */
// Permanent redirects for renamed content ids (former placeholder slugs).
// These live in the Next routing layer (NOT web/public/_redirects) because
// on Cloudflare Pages the Functions layer takes priority over _redirects,
// so static-file redirects never fire for SSR-fallback routes.
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      { source: "/faq/allergy-immunology-faq-ai-faq-001", destination: "/faq/allergy-immunology-faq-allergy-vs-food-intolerance", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-002", destination: "/faq/allergy-immunology-faq-allergy-fade-over-time", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-003", destination: "/faq/allergy-immunology-faq-immunotherapy-explained", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-004", destination: "/faq/allergy-immunology-faq-exercise-with-asthma", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-005", destination: "/faq/allergy-immunology-faq-is-eczema-contagious", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-006", destination: "/faq/allergy-immunology-faq-anaphylaxis-what-to-do", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-007", destination: "/faq/allergy-immunology-faq-stress-and-hives", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-008", destination: "/faq/allergy-immunology-faq-is-skin-prick-test-painful", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-009", destination: "/faq/allergy-immunology-faq-dust-mite-control", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-010", destination: "/faq/allergy-immunology-faq-cure-for-allergies", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-011", destination: "/faq/allergy-immunology-faq-child-milk-allergy-outgrow", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-012", destination: "/faq/allergy-immunology-faq-rescue-vs-controller-inhaler", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-013", destination: "/faq/allergy-immunology-faq-adult-onset-allergy", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-014", destination: "/faq/allergy-immunology-faq-air-purifiers-effectiveness", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-015", destination: "/faq/allergy-immunology-faq-oral-allergy-syndrome", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-016", destination: "/faq/allergy-immunology-faq-asthma-action-plan", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-017", destination: "/faq/allergy-immunology-faq-food-allergy-gi-symptoms", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-018", destination: "/faq/allergy-immunology-faq-common-food-allergens", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-019", destination: "/faq/allergy-immunology-faq-drug-allergies", permanent: true },
      { source: "/faq/allergy-immunology-faq-ai-faq-020", destination: "/faq/allergy-immunology-faq-moisturizing-for-eczema", permanent: true },
      { source: "/blog/ai-condition-001", destination: "/blog/allergic-rhinitis-hay-fever", permanent: true },
      { source: "/blog/ai-condition-002", destination: "/blog/allergic-asthma-guide", permanent: true },
      { source: "/blog/ai-condition-003", destination: "/blog/atopic-dermatitis-eczema", permanent: true },
      { source: "/blog/ai-condition-004", destination: "/blog/urticaria-angioedema-guide", permanent: true },
      { source: "/blog/ai-condition-005", destination: "/blog/food-allergy-overview", permanent: true },
      { source: "/blog/ai-proc-001", destination: "/blog/skin-prick-test-procedure", permanent: true },
      { source: "/blog/ai-proc-002", destination: "/blog/pulmonary-function-test-guide", permanent: true },
      { source: "/blog/ai-proc-003", destination: "/blog/allergy-immunotherapy-shots", permanent: true },
      { source: "/blog/ai-proc-004", destination: "/blog/patch-test-procedure", permanent: true },
      { source: "/blog/ai-proc-005", destination: "/blog/oral-food-challenge-test", permanent: true },
      { source: "/blog/ai-proc-006", destination: "/blog/biologic-therapy-guide", permanent: true },
      { source: "/blog/ai-proc-007", destination: "/blog/epinephrine-autoinjector-training", permanent: true },
      { source: "/blog/ai-proc-008", destination: "/blog/oral-immunotherapy-oit", permanent: true },
      { source: "/blog/ai-symptom-001", destination: "/blog/respiratory-allergy-symptoms", permanent: true },
      { source: "/blog/ai-symptom-002", destination: "/blog/skin-allergy-symptoms", permanent: true },
      { source: "/blog/ai-symptom-003", destination: "/blog/food-allergy-symptoms", permanent: true },
      { source: "/blog/ai-symptom-004", destination: "/blog/anaphylaxis-signs-prevention", permanent: true },
      { source: "/blog/ai-symptom-005", destination: "/blog/immunodeficiency-symptoms", permanent: true },
    ];
  },
};

export default nextConfig;
