import Link from "next/link";
import { Show } from "@clerk/nextjs";

const features = [
  { t: "Conexión con Coexistence", d: "El cliente conserva su app de WhatsApp Business y la API funciona en el mismo número." },
  { t: "Radiografía del WABA", d: "Estado, calidad, límite, verificación, plantillas y perfil del negocio en un solo lugar." },
  { t: "Webhook directo a tu panel", d: "Los mensajes van de Meta a tu sistema. Nunca pasan por aquí." },
  { t: "Alertas de salud", d: "Te avisamos si el número se desconecta, se bloquea o pierde calidad." },
];

export default function Landing() {
  return (
    <main className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="text-lg font-bold">
            Coexis<span className="text-emerald-600">.</span>
          </div>
          <nav className="flex items-center gap-3">
            <Show when="signed-out">
              <Link href="/sign-in" className="btn-ghost">Entrar</Link>
              <Link href="/sign-up" className="btn-primary">Crear cuenta</Link>
            </Show>
            <Show when="signed-in">
              <Link href="/app" className="btn-primary">Ir al panel</Link>
            </Show>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="max-w-3xl">
          <span className="badge border-emerald-200 bg-emerald-50 text-emerald-700">WhatsApp Coexistence</span>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">
            Conecta WhatsApp y ve <span className="text-emerald-600">todo</span> sobre tu número.
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            Onboarding con el embed de Meta, panel por conexión y radiografía completa del WABA.
            Tus mensajes van directo de Meta a tu propio panel.
          </p>
          <div className="mt-8 flex gap-3">
            <Link href="/sign-up" className="btn-primary px-6 py-3">Empezar</Link>
            <Link href="/app" className="btn-ghost px-6 py-3">Ver panel</Link>
          </div>
        </div>

        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.t} className="card p-5">
              <h3 className="font-semibold">{f.t}</h3>
              <p className="mt-2 text-sm text-slate-600">{f.d}</p>
            </div>
          ))}
        </div>

        <div className="card mt-10 p-6">
          <h2 className="text-xl font-bold">Pago por conexión</h2>
          <p className="mt-2 text-slate-600">
            Sin trial de conexión. Pagas por número conectado y cancelas cuando quieras.
            Demo con un número real y garantía de 7 días.
          </p>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-6 text-sm text-slate-500">
          Coexis — construido sobre EasyCoexistence y Meta Cloud API.
        </div>
      </footer>
    </main>
  );
}
