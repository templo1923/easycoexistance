"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Code2,
  CreditCard,
  Files,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const generalNav: NavItem[] = [
  { href: "/app", label: "Inicio", icon: LayoutDashboard },
];

const monitorNav: NavItem[] = [
  { href: "/app/conexiones", label: "Conexiones", icon: Smartphone },
  { href: "/app/uso", label: "Uso", icon: BarChart3 },
  { href: "/app/plantillas", label: "Plantillas", icon: Files },
  { href: "/app/alertas", label: "Alertas", icon: AlertTriangle },
];

const developerNav: NavItem[] = [
  { href: "/app/desarrolladores", label: "Desarrolladores", icon: Code2 },
];

const accountNav: NavItem[] = [
  { href: "/app/configuracion", label: "Configuración", icon: Settings },
  { href: "/app/cuenta", label: "Cuenta y pago", icon: CreditCard },
];

const adminNav: NavItem[] = [
  { href: "/app/admin", label: "Admin", icon: ShieldCheck },
];

function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  item,
  pathname,
  onNavigate,
  compact = false,
}: {
  item: NavItem;
  pathname: string;
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
        compact ? "py-2.5" : "py-2"
      } ${
        active
          ? "bg-accent-soft text-accent"
          : "text-muted hover:bg-surface-2 hover:text-foreground"
      }`}
    >
      <Icon className="size-4 shrink-0" />
      {item.label}
    </Link>
  );
}

function NavGroups({
  pathname,
  admin,
  onNavigate,
  compact = false,
}: {
  pathname: string;
  admin: boolean;
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const groups = [
    { label: null, items: generalNav },
    { label: "Monitoreo", items: monitorNav },
    { label: "Desarrollo", items: developerNav },
    { label: "Cuenta", items: accountNav },
    ...(admin ? [{ label: "Plataforma", items: adminNav }] : []),
  ];

  return (
    <>
      {groups.map((group) => (
        <div key={group.label ?? "general"} className="space-y-1">
          {group.label && (
            <div className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted/70">
              {group.label}
            </div>
          )}
          {group.items.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              pathname={pathname}
              onNavigate={onNavigate}
              compact={compact}
            />
          ))}
        </div>
      ))}
    </>
  );
}

function Logo({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/app" onClick={onNavigate} className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-xl brand-grad text-white shadow-sm">
        <MessageSquare className="size-4" />
      </span>
      <span className="font-display text-lg font-semibold tracking-tight">Coexis</span>
    </Link>
  );
}

type Health = {
  total: number;
  connected: number;
  openAlerts: number;
  red: number;
  blocked: number;
};

function HealthPill() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/overview", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
        .then((j) => {
          if (alive) setHealth(j);
        })
        .catch(() => {});

    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  if (!health) {
    return <span className="hidden h-7 w-40 animate-pulse rounded-full bg-surface-2 sm:block" />;
  }

  if (health.total === 0) {
    return (
      <span className="hidden items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted sm:inline-flex">
        <span className="size-1.5 rounded-full bg-muted" />
        Sin números conectados
      </span>
    );
  }

  const attention = Math.max(health.openAlerts, health.red + health.blocked);
  if (attention > 0) {
    return (
      <Link
        href="/app/alertas"
        className="hidden items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-400 sm:inline-flex"
      >
        <AlertTriangle className="size-3.5" />
        {attention} {attention === 1 ? "requiere atención" : "requieren atención"}
      </Link>
    );
  }

  return (
    <span className="hidden items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted sm:inline-flex">
      <span className="size-1.5 rounded-full bg-emerald-500" />
      Todo en orden
    </span>
  );
}

export function AppShell({
  children,
  admin,
  email,
}: {
  children: React.ReactNode;
  admin: boolean;
  email?: string | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <div className="min-h-screen md:flex">
      <aside className="app-sidebar sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border md:flex">
        <div className="flex h-16 items-center border-b border-border px-5">
          <Logo />
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto p-3">
          <NavGroups pathname={pathname} admin={admin} />
        </nav>
        <div className="space-y-1 border-t border-border p-3">
          <NavLink
            item={{ href: "/app/ayuda", label: "Ayuda y soporte", icon: LifeBuoy }}
            pathname={pathname}
          />
          <div className="flex items-center gap-1.5 px-3 pt-2 text-[11px] text-muted/70">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Cloud API · monitoreo activo
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-topbar sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-border px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Abrir navegación"
              className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-foreground"
            >
              <Menu className="size-5" />
            </button>
            <Logo />
          </div>

          <div className="hidden items-center md:flex">
            <HealthPill />
          </div>

          <div className="ml-auto flex items-center gap-3">
            {email && <span className="hidden max-w-[220px] truncate text-xs text-muted lg:block">{email}</span>}
            <UserButton />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8">{children}</main>
      </div>

      {open && (
        <div
          className="animate-overlay-in fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setOpen(false)}
        >
          <div
            className="animate-drawer-in absolute inset-y-0 left-0 flex w-72 max-w-[80%] flex-col border-r border-border bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between border-b border-border px-5">
              <Logo onNavigate={() => setOpen(false)} />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar navegación"
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-5 overflow-y-auto p-3">
              <NavGroups
                pathname={pathname}
                admin={admin}
                onNavigate={() => setOpen(false)}
                compact
              />
            </nav>
            <div className="space-y-1 border-t border-border p-3">
              <NavLink
                item={{ href: "/app/ayuda", label: "Ayuda y soporte", icon: LifeBuoy }}
                pathname={pathname}
                onNavigate={() => setOpen(false)}
                compact
              />
              <Link
                href="/app/conectar"
                onClick={() => setOpen(false)}
                className="flex items-center justify-between rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-accent-foreground"
              >
                Conectar número
                <ArrowUpRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
