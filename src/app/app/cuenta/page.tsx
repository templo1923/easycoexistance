import Link from "next/link";
import { ArrowUpRight, CreditCard } from "lucide-react";

export default function Cuenta() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Cuenta y pago</h1>
      <p className="mt-1 text-sm text-muted">Plan por conexión. Sin trial de conexión.</p>

      <div className="card mt-6 p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent">
            <CreditCard className="size-4" />
          </span>
          <div>
            <h2 className="font-semibold">Plan actual</h2>
            <p className="text-xs text-muted">Facturación por número activo</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-muted">
          La facturación automática aún no está activa. Mientras tanto, las conexiones se gestionan
          manualmente desde el panel de administración.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-surface-2 p-4">
            <div className="text-xs text-muted">Conexiones pagadas</div>
            <div className="mt-1 text-xl font-semibold">—</div>
          </div>
          <div className="rounded-xl bg-surface-2 p-4">
            <div className="text-xs text-muted">Próxima renovación</div>
            <div className="mt-1 text-xl font-semibold">—</div>
          </div>
          <div className="rounded-xl bg-surface-2 p-4">
            <div className="text-xs text-muted">Estado</div>
            <div className="mt-1 text-xl font-semibold">Manual</div>
          </div>
        </div>
        <Link href="/app/conectar" className="btn-primary mt-5">
          Conectar otro número
          <ArrowUpRight className="size-4" />
        </Link>
      </div>

      <div className="card mt-4 p-6">
        <h2 className="font-semibold">Demo y garantía</h2>
        <p className="mt-2 text-sm text-muted">
          Demo con un número real y garantía de 7 días. La activación automática se habilitará con la
          pasarela de pago.
        </p>
      </div>
    </div>
  );
}
