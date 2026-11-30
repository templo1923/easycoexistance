import Link from "next/link";

export default function Cuenta() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold">Cuenta y pago</h1>
      <p className="text-sm text-slate-500">Plan por conexión. Sin trial de conexión.</p>

      <div className="card mt-6 p-6">
        <h2 className="font-semibold">Plan actual</h2>
        <p className="mt-2 text-sm text-slate-600">
          Aún no hay facturación conectada (fase 4). Por ahora todas las conexiones quedan activas.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Conexiones pagadas</div>
            <div className="text-xl font-bold">—</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Próxima renovación</div>
            <div className="text-xl font-bold">—</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Estado</div>
            <div className="text-xl font-bold">Sin Stripe</div>
          </div>
        </div>
        <Link href="/app/conectar" className="btn-primary mt-5">Conectar otro número</Link>
      </div>

      <div className="card mt-4 p-6">
        <h2 className="font-semibold">Demo y garantía</h2>
        <p className="mt-2 text-sm text-slate-600">
          Demo con un número real y garantía de 7 días. Se activa en la fase de pagos.
        </p>
      </div>
    </div>
  );
}
