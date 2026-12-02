import Link from "next/link";
import { headers } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { findOnboardingLink, linkIsExpired } from "@/lib/developer";
import { OnboardingConnect } from "./client";

export const dynamic = "force-dynamic";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link href="/" className="font-display text-lg font-semibold tracking-tight">
            coexis
          </Link>
          <Link href="/sign-in" className="text-sm text-muted hover:text-foreground">
            Iniciar sesión
          </Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col px-4 py-12">{children}</main>
    </div>
  );
}

export default async function OnboardingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const found = await findOnboardingLink(token);

  if (!found) {
    return (
      <Shell>
        <div className="card p-8 text-center">
          <h1 className="font-display text-xl font-semibold">Enlace no encontrado</h1>
          <p className="mt-2 text-sm text-muted">Pide a quien te invitó un enlace nuevo.</p>
        </div>
      </Shell>
    );
  }

  const { link, tenant, accountName } = found;

  if (linkIsExpired(link)) {
    return (
      <Shell>
        <div className="card p-8 text-center">
          <h1 className="font-display text-xl font-semibold">Enlace expirado</h1>
          <p className="mt-2 text-sm text-muted">Pide a quien te invitó que genere uno nuevo.</p>
        </div>
      </Shell>
    );
  }

  if (link.usedAt) {
    return (
      <Shell>
        <div className="card p-8 text-center">
          <h1 className="font-display text-xl font-semibold">Enlace ya utilizado</h1>
          <p className="mt-2 text-sm text-muted">Este enlace ya conectó un número.</p>
          <Link href="/app" className="btn-primary mt-4">
            Ir a mi panel
          </Link>
        </div>
      </Shell>
    );
  }

  const { userId } = await auth();
  const h = await headers();
  const proto = h.get("x-forwarded-proto") || "https";
  const host = h.get("host") || "localhost:3000";
  const origin = (process.env.APP_URL || `${proto}://${host}`).replace(/\/$/, "");
  const redirect = `${origin}/onboarding/${token}`;

  return (
    <Shell>
      <div className="card p-8">
        <span className="badge border-accent/30 bg-accent-soft text-accent">Invitación</span>
        <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight">
          Conecta tu WhatsApp Business
        </h1>
        <p className="mt-2 text-sm text-muted">
          {accountName ? `${accountName} te invitó` : "Te invitaron"} a conectar{" "}
          <span className="font-medium text-foreground">{tenant.name}</span> a Coexis. Vas a crear tu
          propia cuenta y verás tu panel de monitoreo.
        </p>

        <div className="mt-6 grid gap-3 text-sm">
          <div className="flex gap-3 rounded-xl border border-border p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
              1
            </span>
            <div>
              <p className="font-medium">Crea tu cuenta</p>
              <p className="text-muted">Solo necesitas un correo. Tu cuenta queda separada de la del desarrollador.</p>
            </div>
          </div>
          <div className="flex gap-3 rounded-xl border border-border p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
              2
            </span>
            <div>
              <p className="font-medium">Conecta el número</p>
              <p className="text-muted">Se abre el flujo oficial de Meta con WhatsApp Coexistence.</p>
            </div>
          </div>
          <div className="flex gap-3 rounded-xl border border-border p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
              3
            </span>
            <div>
              <p className="font-medium">Usa tu panel</p>
              <p className="text-muted">Estado, calidad, plantillas, alertas y eventos de tu conexión.</p>
            </div>
          </div>
        </div>

        <div className="mt-6">
          {userId ? (
            <OnboardingConnect token={token} />
          ) : (
            <>
              <Link
                href={`/sign-up?redirect_url=${encodeURIComponent(redirect)}`}
                className="btn-primary w-full py-3"
              >
                Crear cuenta y continuar
              </Link>
              <p className="mt-3 text-center text-sm text-muted">
                ¿Ya tienes cuenta?{" "}
                <Link
                  href={`/sign-in?redirect_url=${encodeURIComponent(redirect)}`}
                  className="text-accent hover:underline"
                >
                  Inicia sesión
                </Link>
              </p>
            </>
          )}
        </div>

        <p className="mt-4 text-xs text-muted">
          Al continuar aceptas los términos y la política de privacidad de Coexis.
        </p>
      </div>
    </Shell>
  );
}
