"use client";

import { cn } from "@triply/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const icon = (path: ReactNode) => (
  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {path}
  </svg>
);

const items = [
  { href: "/", label: "Início", icon: icon(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />) },
  {
    href: "/explorar",
    label: "Explorar",
    icon: icon(
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M15.5 8.5l-2 5-5 2 2-5z" />
      </>,
    ),
  },
  {
    href: "/viagens",
    label: "Viagens",
    icon: icon(
      <>
        <path d="M9 4l6 2 5-2v14l-5 2-6-2-5 2V6z" />
        <path d="M9 4v14M15 6v14" />
      </>,
    ),
  },
  {
    href: "/perfil",
    label: "Perfil",
    icon: icon(
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>,
    ),
  },
];

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

function NavLink({ href, label, children, active }: { href: string; label: string; children: ReactNode; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-13 min-w-15 flex-col items-center justify-center gap-1 rounded-md text-[11px]",
        active ? "font-semibold text-link" : "font-medium text-fg-muted hover:text-fg",
      )}
    >
      {children}
      {label}
    </Link>
  );
}

/** Navegação principal. O botão central abre o assistente de IA. */
export function BottomNav() {
  const pathname = usePathname();
  const [home, explore, trips, profile] = items;
  if (!home || !explore || !trips || !profile) return null;
  const assistantActive = isActive(pathname, "/assistente");
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex h-[84px] max-w-[640px] items-center justify-around px-2.5 pb-3">
        <NavLink {...home} active={isActive(pathname, home.href)}>
          {home.icon}
        </NavLink>
        <NavLink {...explore} active={isActive(pathname, explore.href)}>
          {explore.icon}
        </NavLink>
        <Link
          href="/assistente"
          aria-label="Perguntar ao Triply"
          aria-current={assistantActive ? "page" : undefined}
          className="-mt-8 inline-flex size-15 items-center justify-center rounded-full border-4 border-bg-subtle text-white shadow-ai"
          style={{ background: "var(--tp-gradient-brand)" }}
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 5h16v11H9l-5 4z" />
          </svg>
        </Link>
        <NavLink {...trips} active={isActive(pathname, trips.href)}>
          {trips.icon}
        </NavLink>
        <NavLink {...profile} active={isActive(pathname, profile.href)}>
          {profile.icon}
        </NavLink>
      </div>
    </nav>
  );
}
