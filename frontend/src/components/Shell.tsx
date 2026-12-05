"use client";

import { Bell, FlaskConical, History, LayoutDashboard, LogOut, Menu, ScanSearch, Server, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { api } from "@/lib/api";
import { useAuth } from "@/lib/hooks";

import { Assistant } from "./Assistant";
import { Mark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { cx } from "./ui";

const NAV = [
  { href: "/overview", label: "Overview", Icon: LayoutDashboard },
  { href: "/machines", label: "Machines", Icon: Server },
  { href: "/analyze", label: "Analyze data", Icon: ScanSearch },
  { href: "/simulator", label: "Simulator", Icon: SlidersHorizontal },
  { href: "/alerts", label: "Alerts", Icon: Bell },
  { href: "/model-lab", label: "Model Lab", Icon: FlaskConical },
  { href: "/history", label: "History", Icon: History },
];

// Each nav row is 40px with 2px between rows; the active marker slides by this step.
const ROW = 42;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function UserArea({ onLogout }: { onLogout: () => void }) {
  const { user } = useAuth();
  if (!user) return <div className="h-[92px]" />;
  return (
    <div className="space-y-2">
      <div className="flex min-w-0 items-center gap-2.5 px-1">
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-accent-soft text-xs font-semibold text-accent-ink">{user.name.slice(0, 1).toUpperCase()}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{user.name}</span>
          <span className="block truncate text-xs text-muted">{user.email}</span>
        </span>
      </div>
      <button
        type="button"
        onClick={onLogout}
        className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-hairline text-sm font-medium text-ink-2 transition-colors hover:border-signal/30 hover:bg-signal-soft hover:text-signal"
      >
        <LogOut aria-hidden size={16} strokeWidth={1.75} /> Log out
      </button>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { user, ready, setUser } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const activeIndex = NAV.findIndex((n) => isActive(pathname, n.href));

  // Signed-out visitors go to sign-in and come back here afterwards. Not while logging out,
  // which heads to the landing page instead.
  useEffect(() => {
    if (ready && !user && !leaving) router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, leaving, pathname, router]);

  async function logout() {
    setLeaving(true);
    await api.logout().catch(() => undefined);
    router.push("/");
    setUser(null);
  }
  const current = NAV[activeIndex]?.label;

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent">
        Skip to content
      </a>
      <aside className="sticky top-0 z-20 border-b border-hairline bg-panel/90 backdrop-blur-md lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r lg:bg-panel lg:px-3 lg:py-5">
        <div className="flex items-center justify-between px-4 py-4 lg:px-3 lg:py-0">
          <Link href="/overview" className="group flex items-center gap-2.5" aria-label="FaultLens overview">
            <span className="transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-[-12deg]"><Mark /></span>
            <span className="text-[1.0625rem] font-semibold tracking-[-0.01em]">FaultLens</span>
          </Link>
          <button
            type="button"
            className="grid size-10 place-items-center rounded-lg hover:bg-ground lg:hidden"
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
          className={cx("flex-col px-4 pb-4 lg:mt-7 lg:flex lg:flex-1 lg:px-0 lg:pb-0", open ? "flex" : "hidden")}
        >
          <p className="mb-2 px-3 text-xs font-medium text-muted">Menu</p>
          <div className="relative flex flex-col gap-0.5">
            {activeIndex >= 0 && (
              <span aria-hidden className="absolute inset-x-0 h-10 rounded-lg bg-accent-soft transition-[top] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ top: activeIndex * ROW }} />
            )}
            {NAV.map(({ href, label, Icon }) => {
              const active = isActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={cx(
                    "group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-200",
                    active ? "text-accent-ink" : "text-ink-2 hover:bg-ground hover:text-ink",
                  )}
                >
                  <Icon aria-hidden size={18} strokeWidth={active ? 2.2 : 1.8} className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110" />
                  {label}
                </Link>
              );
            })}
          </div>
          <div className="mt-4 space-y-2 border-t border-hairline pt-4 lg:mt-auto">
            <ThemeToggle />
            <UserArea onLogout={() => void logout()} />
          </div>
        </nav>
      </aside>
      <main id="main" className="min-w-0 flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pt-7">
        {/* Rendered but hidden until the session is confirmed, so signed-out visitors never see it */}
        <div key={pathname} hidden={!user} className="anim-rise mx-auto max-w-[1180px]">{children}</div>
      </main>
      <Assistant />
    </div>
  );
}
