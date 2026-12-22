"use client";

import { useEffect, useState } from "react";
import { SunIcon, MoonIcon } from "./Icons";

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("mediswitch_theme", next ? "dark" : "light");
    } catch {}
  }

  return (
    <button className="icon-btn" onClick={toggle} aria-label="تبديل الوضع الليلي" title="الوضع الليلي">
      {dark ? <SunIcon size={19} /> : <MoonIcon size={19} />}
    </button>
  );
}
