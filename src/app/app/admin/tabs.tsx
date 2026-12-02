import Link from "next/link";

export function AdminTabs({ active }: { active: "cuentas" | "pagos" }) {
  const items = [
    { key: "cuentas", href: "/app/admin", label: "Cuentas" },
    { key: "pagos", href: "/app/admin/pagos", label: "Pasarelas de pago" },
  ] as const;
  return (
    <div className="mb-5 flex gap-1 border-b border-border">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          className={`px-4 py-2 text-sm font-semibold ${
            active === i.key
              ? "border-b-2 border-accent text-accent"
              : "text-muted hover:text-foreground"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}
