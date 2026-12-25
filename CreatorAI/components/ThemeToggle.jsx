"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "theme";
const THEME_EVENT = "creatorai-theme-change";

function getBrowserTheme() {
  if (typeof window === "undefined") return "light";

  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "dark" || saved === "light") return saved;

  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }

  return "light";
}

function subscribeTheme(callback) {
  if (typeof window === "undefined") return () => {};

  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => callback();

  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onChange);
  media.addEventListener("change", onChange);

  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    media.removeEventListener("change", onChange);
  };
}

/** Ghost icon button (sits on the dark header). */
export default function ThemeToggle({ className = "" }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getBrowserTheme,
    () => "light"
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setTheme = useCallback((nextTheme) => {
    try {
      localStorage.setItem(STORAGE_KEY, nextTheme);
      document.cookie = `theme=${nextTheme}; path=/; max-age=${60 * 60 * 24 * 365}`;
    } catch {}

    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(THEME_EVENT));
    }
  }, []);

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className={`inline-grid h-10 w-10 place-items-center rounded-xl border border-white/16 bg-white/[.03] text-[#e3e5ec] transition-colors hover:border-white/32 hover:bg-white/[.07] ${className}`}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
