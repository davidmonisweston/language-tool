"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { useTransition, PropsWithChildren } from "react";
import { signOut } from "@/app/(auth)/actions";
import { useTranslations } from "next-intl";

const NAV_ICONS = {
  home: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
      <polyline points="9 22 9 12 15 12 15 22"/>
    </svg>
  ),
  learn: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
    </svg>
  ),
  review: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10"/>
      <polyline points="1 20 1 14 7 14"/>
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
    </svg>
  ),
  progress: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10"/>
      <line x1="12" y1="20" x2="12" y2="4"/>
      <line x1="6" y1="20" x2="6" y2="14"/>
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"/>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>
  ),
  admin: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7"/>
      <rect x="14" y="3" width="7" height="7"/>
      <rect x="14" y="14" width="7" height="7"/>
      <rect x="3" y="14" width="7" height="7"/>
    </svg>
  ),
  signOut: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
      <polyline points="16 17 21 12 16 7"/>
      <line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
  ),
} as const;

type NavKey = "home" | "learn" | "review" | "progress" | "settings" | "admin";

// Placement is intentionally absent: it is reachable only by direct URL now
// (ADR/none — product decision), so an idle visit can't recalibrate the band.
// The dashboard ("home") is the learning hub via StartLessonButton.
const NAV_LINKS: { href: Route; key: NavKey }[] = [
  { href: "/dashboard" as Route, key: "home" },
  { href: "/reviews" as Route, key: "review" },
  { href: "/progress" as Route, key: "progress" },
  { href: "/settings" as Route, key: "settings" },
  { href: "/admin" as Route, key: "admin" },
];

export function AppShell({ children }: PropsWithChildren) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <span className="brand">
          <svg className="brand-flag" viewBox="0 0 3 2" aria-hidden="true">
            <rect width="3" height="2" fill="#21468B" />
            <rect width="3" height="1.3333" fill="#FFFFFF" />
            <rect width="3" height="0.6667" fill="#AE1C28" />
          </svg>
          {t("brand")}
          <small>{t("tagline")}</small>
        </span>
        <nav className="nav-links" aria-label={t("ariaPrimary")}>
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav-link${pathname.startsWith(link.href) ? " active" : ""}`}
            >
              {NAV_ICONS[link.key]}
              {t(link.key)}
            </Link>
          ))}
          <button
            className="nav-link nav-signout"
            disabled={pending}
            onClick={() => startTransition(() => signOut())}
          >
            {NAV_ICONS.signOut}
            {t("signOut")}
          </button>
        </nav>
      </aside>

      <main className="content">{children}</main>

      <nav className="tab-bar" aria-label={t("ariaMobile")}>
        {NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={pathname.startsWith(link.href) ? "active" : ""}
          >
            {NAV_ICONS[link.key]}
            {t(link.key)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
