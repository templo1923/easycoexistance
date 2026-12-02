import Link from "next/link";
import { Show } from "@clerk/nextjs";
import {
  Activity,
  ArrowUpRight,
  Check,
  Code,
  FileText,
  HeartPulse,
  Lock,
  MessageCircle,
  Shield,
  Smartphone,
  Users,
  X,
} from "lucide-react";

const features = [
  {
    icon: Smartphone,
    title: "Onboarding con Coexistence",
    body: "El cliente conserva su app de WhatsApp Business y la API funciona en el mismo número.",
  },
  {
    icon: MessageCircle,
    title: "Mensajes directos a tu CRM",
    body: "Meta entrega el contenido a tu webhook. Coexis no recibe ni guarda las conversaciones.",
  },
  {
    icon: Activity,
    title: "Calidad y límite monitoreados",
    body: "Rating, tier, bloqueos y estado del número revisados de forma continua.",
  },
  {
    icon: FileText,
    title: "Plantillas bajo control",
    body: "Estado de aprobación, categoría e idioma, sincronizados desde Meta.",
  },
  {
    icon: HeartPulse,
    title: "Alertas antes del problema",
    body: "Te avisamos si un número se desconecta, pierde calidad o deja de tener token.",
  },
  {
    icon: Code,
    title: "Credenciales listas para integrar",
    body: "Phone Number ID, WABA ID y token de envío disponibles para tu otro panel.",
  },
];

const steps = [
  {
    title: "Conecta",
    body: "Abre el onboarding oficial. El número se registra y el webhook queda configurado.",
  },
  {
    title: "Rutea",
    body: "Los mensajes van de Meta directo a tu sistema. Coexis solo ve eventos de gestión.",
  },
  {
    title: "Monitorea",
    body: "Calidad, límite, plantillas y estado en un panel, con alertas cuando algo cambia.",
  },
];

const compare = [
  {
    bad: "Los bridges QR pueden terminar en un número baneado.",
    good: "Conexión sobre la API oficial de Meta, sin riesgo de bridge.",
  },
  {
    bad: "Un tercero puede leer cada conversación.",
    good: "El contenido va directo a tu webhook; Coexis no lo recibe.",
  },
  {
    bad: "El precio “sin límites” esconde costo y riesgo.",
    good: "Pago por número activo y tarifas de Meta sin markup.",
  },
];

const faqs = [
  [
    "¿Coexis es un BSP o reemplaza a Meta?",
    "No. Coexis es una capa de onboarding y monitoreo sobre EasyCoexistence y la API oficial de WhatsApp Cloud. Tu número sigue siendo de tu negocio.",
  ],
  [
    "¿Coexis puede leer los mensajes?",
    "No. Los mensajes se entregan directamente al webhook que definas en tu CRM o bot. Coexis trabaja con identificadores, salud del número, plantillas y eventos de gestión.",
  ],
  [
    "¿Qué es Coexistence?",
    "Es poder seguir usando la app de WhatsApp Business en el teléfono mientras la API oficial funciona en el mismo número. Así tu equipo atiende manualmente y tu sistema automatiza.",
  ],
  [
    "¿Puedo cambiar el webhook después?",
    "Sí. En el detalle de cada conexión puedes aplicar, probar, rotar el secreto o quitar el webhook cuando quieras.",
  ],
  [
    "¿Cómo se cobra?",
    "Por número activo al mes. Meta cobra los mensajes directamente a tu cuenta según sus tarifas; Coexis no agrega markup por mensaje.",
  ],
];

export default function Landing() {
  return (
    <main className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-border bg-background backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-xl brand-grad text-white shadow-sm">
              <MessageCircle className="size-4" />
            </span>
            <span className="font-display text-lg font-semibold tracking-tight">Coexis</span>
          </Link>
          <nav className="hidden items-center gap-8 text-sm text-muted md:flex">
            <a href="#como-funciona" className="hover:text-foreground">Cómo funciona</a>
            <a href="#privacidad" className="hover:text-foreground">Privacidad</a>
            <a href="#plataforma" className="hover:text-foreground">API</a>
            <a href="#precio" className="hover:text-foreground">Precio</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Show when="signed-out">
              <Link href="/sign-in" className="btn-ghost">Entrar</Link>
              <Link href="/sign-up" className="btn-primary">Crear cuenta</Link>
            </Show>
            <Show when="signed-in">
              <Link href="/app" className="btn-primary">
                Ir al panel
                <ArrowUpRight className="size-4" />
              </Link>
            </Show>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-dotgrid opacity-40" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] brand-glow opacity-30" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-16 lg:grid-cols-2 lg:gap-10 lg:pt-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-muted">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              WhatsApp Coexistence · Cloud API oficial
            </span>
            <h1 className="mt-6 text-balance font-display text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl">
              Tus mensajes van a tu CRM.
              <span className="text-muted"> Coexis cuida el número.</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
              Onboarding, ruteo y monitoreo para WhatsApp Business. El contenido de las conversaciones
              nunca pasa por Coexis: solo la salud del número, las plantillas y los eventos de gestión.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/sign-up" className="btn-primary h-12 px-7 text-[15px]">
                Conectar un número
                <ArrowUpRight className="size-4" />
              </Link>
              <a href="#como-funciona" className="btn-ghost h-12 px-7 text-[15px]">
                Ver cómo funciona
              </a>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-accent" /> Pago por conexión</span>
              <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-accent" /> Sin markup de Meta</span>
              <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-accent" /> Cancela cuando quieras</span>
            </div>
          </div>

          <div className="relative">
            <div className="card relative overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-border px-5 py-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <span className="grid size-7 place-items-center rounded-lg bg-accent-soft text-accent">
                    <MessageCircle className="size-4" />
                  </span>
                  Ruta del mensaje
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[11px] text-muted">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  En vivo
                </span>
              </div>

              <div className="space-y-3 p-5">
                <div className="flex items-center justify-between rounded-xl border border-border bg-surface-2 px-4 py-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted">Cliente</div>
                    <div className="mt-1 text-sm">¿Ya salió mi pedido?</div>
                  </div>
                  <Smartphone className="size-4 text-muted" />
                </div>
                <div className="flex justify-center text-muted">↓</div>
                <div className="flex items-center justify-between rounded-xl border border-accent/40 bg-accent-soft px-4 py-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-accent">Meta Cloud API</div>
                    <div className="mt-1 text-sm">Entrega oficial y firmada</div>
                  </div>
                  <Shield className="size-4 text-accent" />
                </div>
                <div className="flex justify-center text-muted">↓</div>
                <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted">Tu CRM / bot</div>
                    <div className="mt-1 text-sm">Recibe el contenido completo</div>
                  </div>
                  <Code className="size-4 text-muted" />
                </div>
              </div>

              <div className="border-t border-border bg-surface-2/60 px-5 py-4">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Lo que ve Coexis</span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Lock className="size-3.5 text-accent" />
                    Sin contenido
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Calidad", "Alta"],
                    ["Límite", "1K / 24h"],
                    ["Token", "Listo"],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-border bg-surface px-2 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
                      <div className="mt-0.5 text-xs font-semibold">{value}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-surface-2/40">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-6 py-5 text-sm text-muted">
          <span className="font-medium text-foreground">Cloud API oficial</span>
          <span>Message-blind por diseño</span>
          <span>Coexistence real</span>
          <span>Monitoreo continuo</span>
          <span>Alertas de salud</span>
        </div>
      </section>

      <section id="producto" className="mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">El control plane</span>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Todo alrededor del mensaje. Nada del mensaje.
          </h2>
          <p className="mt-4 text-muted">
            Onboarding, ruteo y monitoreo para WhatsApp Business. Tus conversaciones se quedan contigo.
          </p>
        </div>
        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title}>
                <div className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
                  <Icon className="size-5" />
                </div>
                <h3 className="mt-4 font-medium">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{feature.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="border-t border-border bg-surface-2/40">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Dos formas de usarlo</span>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Para tu negocio y para la plataforma que lo atiende.
            </h2>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <div className="card elev-card p-8">
              <Smartphone className="size-6 text-accent" />
              <h3 className="mt-4 text-lg font-medium">Conecta tus propios números</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Usa la app de WhatsApp Business y la API en el mismo número. Monitorea calidad, límite y
                plantillas desde un solo panel.
              </p>
              <Link href="/sign-up" className="btn-primary mt-5">
                Conectar número
                <ArrowUpRight className="size-4" />
              </Link>
            </div>
            <div className="card elev-card p-8">
              <Users className="size-6 text-accent" />
              <h3 className="mt-4 text-lg font-medium">Ofrécelo a tus clientes</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Si tienes un CRM, bot o SaaS, conecta los números de tus clientes sin convertirte en BSP
                ni construir toda la infraestructura de onboarding.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href="/sign-up?redirect_url=/app/desarrolladores" className="btn-primary">
                  Abrir Desarrolladores
                  <ArrowUpRight className="size-4" />
                </Link>
                <a href="#precio" className="btn-ghost">
                  Ver precio
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="plataforma" className="mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Plataforma</span>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Onboarding, API y uso. Sin exponer tu operación.
          </h2>
          <p className="mt-4 text-muted">
            Si vendes CRM, automatización o soporte, Coexis te da la capa que falta: enlaces para que cada
            cliente conecte su número, una API v1 con scopes y métricas de conversación reportadas por Meta.
          </p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <div className="card p-6">
            <Code className="size-5 text-accent" />
            <h3 className="mt-4 font-medium">API v1 con scopes</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Crea clientes, lee conexiones y eventos con API keys propias. La clave de EasyCoexistence
              nunca sale del servidor.
            </p>
          </div>
          <div className="card p-6">
            <Users className="size-5 text-accent" />
            <h3 className="mt-4 font-medium">Enlaces de onboarding</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Tu cliente crea su cuenta, conecta el número y ve su panel. Tú conservas la relación y el
              tenant para tu integración.
            </p>
          </div>
          <div className="card p-6">
            <Activity className="size-5 text-accent" />
            <h3 className="mt-4 font-medium">Uso sin leer mensajes</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Conversaciones por categoría, día y número desde Meta Conversation Analytics. Coexis no
              recibe el contenido.
            </p>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/sign-up?redirect_url=/app/desarrolladores" className="btn-primary">
            Explorar la API
            <ArrowUpRight className="size-4" />
          </Link>
          <span className="text-xs text-muted">Disponible en el panel, sección Desarrolladores.</span>
        </div>
      </section>

      <section id="como-funciona" className="mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Cómo funciona</span>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            De cero a monitoreado en tres pasos.
          </h2>
        </div>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-3">
          {steps.map((step, index) => (
            <div key={step.title} className="bg-surface p-8">
              <span className="font-mono text-sm font-semibold text-accent">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="mt-3 text-lg font-medium">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="privacidad" className="bg-[#0b0c0e] text-white">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Privacidad</span>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-5xl">
              No podríamos leer tus mensajes aunque quisiéramos.
            </h2>
            <p className="mt-4 text-white/65">
              El contenido se entrega directamente desde Meta a tu webhook. Coexis no está en el camino
              del mensaje.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <h3 className="text-sm font-medium text-emerald-400">Lo que Coexis guarda</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-white/70">
                {[
                  "Identificadores de conexión y WABA",
                  "Calidad, límite y salud del número",
                  "Estado de aprobación de plantillas",
                  "Eventos de webhook y ciclo de vida",
                  "Historial de acciones del panel",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <h3 className="text-sm font-medium text-red-400">Lo que nunca toca</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-white/70">
                {[
                  "Texto o multimedia de los mensajes",
                  "Contactos y números de tus clientes",
                  "Historial de conversaciones",
                  "Secretos en texto plano",
                  "Cualquier contenido dentro del flujo del mensaje",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <X className="mt-0.5 size-4 shrink-0 text-red-400" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {[
              ["Message-blind por diseño", "El panel no recibe payloads de mensajes; solo metadatos y eventos."],
              ["Secretos cifrados", "Verify tokens, secretos de webhook y llaves de pago se guardan cifrados."],
              ["Aislamiento por cuenta", "Cada conexión queda asociada a su cuenta y las APIs validan el acceso."],
            ].map(([title, body]) => (
              <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <Lock className="size-5 text-emerald-400" />
                <h3 className="mt-4 text-sm font-medium">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/60">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-surface-2/40">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Por qué oficial</span>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              El atajo no oficial cuesta más de lo que cobra.
            </h2>
          </div>
          <div className="mt-12 space-y-4">
            {compare.map((row) => (
              <div key={row.good} className="grid gap-4 rounded-2xl border border-border bg-surface p-6 md:grid-cols-2">
                <div className="flex items-start gap-2 text-sm text-muted">
                  <X className="mt-0.5 size-4 shrink-0 text-red-400" />
                  {row.bad}
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                  {row.good}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="precio" className="mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Precio</span>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Pago simple por número. Meta cobra los mensajes.
          </h2>
          <p className="mt-4 text-muted">
            Pagas por conexión activa al mes. Las tarifas de conversación las cobra Meta directamente,
            sin markup de Coexis.
          </p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <div className="card flex flex-col p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Individual</p>
            <h3 className="mt-2 font-display text-xl font-semibold">Tu negocio</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Panel completo para tus propios números, con alertas, plantillas y uso.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              {["Números ilimitados conectados", "Monitoreo y alertas", "Uso por Meta Analytics"].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="size-4 text-accent" />
                  {item}
                </li>
              ))}
            </ul>
            <Link href="/sign-up" className="btn-primary mt-6">Empezar</Link>
          </div>
          <div className="card flex flex-col border-accent/40 p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Agencia</p>
            <h3 className="mt-2 font-display text-xl font-semibold">Varios clientes</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Separa clientes con tenants, enlaces de onboarding y una vista clara por número.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              {["Clientes y enlaces ilimitados", "Panel para cada cliente final", "API v1 y webhooks"].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="size-4 text-accent" />
                  {item}
                </li>
              ))}
            </ul>
            <Link href="/sign-up?redirect_url=/app/desarrolladores" className="btn-primary mt-6">
              Abrir Desarrolladores
            </Link>
          </div>
          <div className="card flex flex-col p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Plataforma</p>
            <h3 className="mt-2 font-display text-xl font-semibold">A medida</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Para CRMs y SaaS con volumen alto que necesitan integración, soporte y acuerdos propios.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              {["Scopes y límites acordados", "Soporte de integración", "Facturación a medida"].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="size-4 text-accent" />
                  {item}
                </li>
              ))}
            </ul>
            <Link href="/app/ayuda" className="btn-ghost mt-6">Hablar con soporte</Link>
          </div>
        </div>
        <p className="mt-5 text-xs text-muted">
          El pago es por número activo al mes. Los costos de conversación los cobra Meta directamente, sin
          markup de Coexis.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-2">
          <Link href="/sign-up" className="btn-primary">
            Empezar
            <ArrowUpRight className="size-4" />
          </Link>
          <span className="text-xs text-muted">Crea tu cuenta y conecta el primer número.</span>
        </div>
      </section>

      <section id="faq" className="border-t border-border bg-surface-2/40">
        <div className="mx-auto max-w-3xl px-6 py-24">
          <div className="text-center">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">FAQ</span>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Lo que preguntan antes de empezar.
            </h2>
          </div>
          <div className="mt-10 divide-y divide-border rounded-2xl border border-border bg-surface">
            {faqs.map(([question, answer]) => (
              <details key={question} className="group px-6 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {question}
                  <span className="text-xl leading-none text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-28">
        <div className="overflow-hidden rounded-3xl bg-foreground px-8 py-16 text-center text-background elev-card sm:px-16">
          <h2 className="mx-auto max-w-2xl text-balance font-display text-3xl font-semibold tracking-tight sm:text-5xl">
            Pon un número a monitorear hoy.
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-background/65">
            Tu infraestructura, tu control. Coexis se queda fuera del camino del mensaje.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/sign-up" className="btn-primary h-12 px-7 text-[15px]">
              Crear cuenta
              <ArrowUpRight className="size-4" />
            </Link>
            <a
              href="#como-funciona"
              className="inline-flex h-12 items-center justify-center rounded-full border border-background/20 px-7 text-[15px] font-medium text-background hover:bg-background/5"
            >
              Ver cómo funciona
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-muted sm:flex-row">
          <div className="flex items-center gap-2.5">
            <span className="grid size-7 place-items-center rounded-lg brand-grad text-white">
              <MessageCircle className="size-3.5" />
            </span>
            <span className="font-display font-semibold tracking-tight text-foreground">Coexis</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <a href="#como-funciona" className="hover:text-foreground">Cómo funciona</a>
            <a href="#precio" className="hover:text-foreground">Precio</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
            <a href="#privacidad" className="hover:text-foreground">Privacidad</a>
          </div>
          <span>© 2026 Coexis</span>
        </div>
        <div className="mx-auto max-w-6xl px-6 pb-8 text-center text-xs text-muted sm:text-left">
          Construido sobre EasyCoexistence y la API oficial de Meta Cloud.
        </div>
      </footer>
    </main>
  );
}
