"use client";

import { LogIn, LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { api } from "@/lib/api";
import { useAuth } from "@/lib/hooks";

import { Assistant } from "./Assistant";
import { ThemeToggle } from "./ThemeToggle";
import { cx } from "./ui";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/machines", label: "Machines" },
  { href: "/analyze", label: "Analyze data" },
  { href: "/simulator", label: "Simulator" },
  { href: "/alerts", label: "Alerts" },
  { href: "/model-lab", label: "Model Lab" },
  { href: "/history", label: "History" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function UserArea() {
  const { user, ready, setUser } = useAuth();
  const router = useRouter();
  if (!ready) return <div className="h-11" />;
  if (!user) {
    return (
      <Link href="/signin" className="flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-ink-2 hover:bg-panel">
        <LogIn aria-hidden size={16} strokeWidth={1.75} /> Sign in
      </Link>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 rounded-full bg-panel py-1 pl-4 pr-1">
      <span className="truncate text-sm font-medium">{user.name}</span>
      <button
        type="button"
        aria-label="Sign out"
        onClick={async () => {
          await api.logout().catch(() => undefined);
          setUser(null);
          router.push("/");
        }}
        className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-ground hover:text-ink"
      >
        <LogOut aria-hidden size={16} strokeWidth={1.75} />
      </button>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const current = NAV.find((n) => isActive(pathname, n.href))?.label;

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-on-ink">
        Skip to content
      </a>
      <aside className="lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:px-4 lg:py-7">
        <div className="flex items-center justify-between px-4 py-4 lg:px-3 lg:py-0">
          <Link href="/" className="font-dot text-[1.625rem] font-extrabold tracking-[0.04em]" aria-label="FaultLens home">
            FAULTLENS
          </Link>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-full hover:bg-panel lg:hidden"
            aria-expanded={open}
            aria-controls="primary-nav"
            aria-label={open ? "Close menu" : `Open menu (${current ?? "FaultLens"})`}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X aria-hidden size={20} /> : <Menu aria-hidden size={20} />}
          </button>
        </div>
        <nav
          id="primary-nav"
          aria-label="Primary"
          className={cx("flex-col gap-1 px-4 pb-4 lg:mt-8 lg:flex lg:flex-1 lg:px-0 lg:pb-0", open ? "flex" : "hidden")}
        >
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cx(
                  "flex min-h-11 items-center rounded-full px-4 text-[0.9375rem] font-medium transition-colors duration-150",
                  active ? "bg-ink text-on-ink" : "text-ink-2 hover:bg-panel",
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="mt-4 space-y-2 lg:mt-auto">
            <ThemeToggle />
            <UserArea />
          </div>
        </nav>
      </aside>
      <main id="main" className="min-w-0 flex-1 px-4 pb-28 pt-2 sm:px-6 lg:px-8 lg:pt-7">
        <div key={pathname} className="anim-rise mx-auto max-w-[1180px]">{children}</div>
      </main>
      <Assistant />
    </div>
  );
}
