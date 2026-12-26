import FavoritesClient from "./FavoritesClient";

export const runtime = "edge";

export const metadata = {
  title: "Favorites",
  description: "قائمة الأدوية المفضلة المحفوظة على جهازك في MediSwitch.",
  robots: { index: false, follow: true },
};

export default function FavoritesPage() {
  return <FavoritesClient />;
}
