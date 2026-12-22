"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, SearchIcon, HistoryIcon, HeartIcon, UserIcon } from "./Icons";

const items = [
  { href: "/", label: "الرئيسية", Icon: HomeIcon },
  { href: "/search", label: "بحث", Icon: SearchIcon },
  { href: "/history", label: "السجل", Icon: HistoryIcon },
  { href: "/favorites", label: "المفضلة", Icon: HeartIcon },
  { href: "/profile", label: "الحساب", Icon: UserIcon },
];

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="bottom-nav">
      {items.map(({ href, label, Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "active" : ""}>
            <Icon size={21} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
