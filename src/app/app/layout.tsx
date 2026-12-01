import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { isAdmin, requireAccount } from "@/lib/auth";

const baseNav = [
  { href: "/app", label: "Inicio" },
  { href: "/app/conexiones", label: "Conexiones" },
  { href: "/app/plantillas", label: "Plantillas" },
  { href: "/app/alertas", label: "Alertas" },
  { href: "/app/cuenta", label: "Cuenta y pago" },
  { href: "/app/ayuda", label: "Ayuda" },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  let admin = false;
  try {
    admin = isAdmin(await requireAccount());
  } catch {}
  const nav = admin
    ? [...baseNav.slice(0, 4), { href: "/app/admin", label: "Admin" }, ...baseNav.slice(4)]
    : baseNav;
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-slate-200 bg-white md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-4">
          <Link href="/app" className="text-lg font-bold">
            Coexis<span className="text-emerald-600">.</span>
          </Link>
          <div className="md:hidden">
            <UserButton />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-3 border-t border-slate-200 px-5 py-4 md:flex">
          <UserButton />
          <span className="text-sm text-slate-500">Mi cuenta</span>
        </div>
      </aside>
      <main className="flex-1 p-5 sm:p-8">{children}</main>
    </div>
  );
}
