import Link from "next/link";
import { headers } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { findOnboardingLink, linkIsExpired } from "@/lib/developer";
import { getAccountSettings } from "@/lib/settings";
import { OnboardingConnect } from "./client";

export const dynamic = "force-dynamic";

function Shell({
  children,
  brandName,
  brandLogoUrl,
  signIn,
}: {
  children: React.ReactNode;
  brandName: string;
  brandLogoUrl?: string | null;
  signIn: string;
}) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
            {brandLogoUrl ? (
              <span
                className="size-7 rounded-lg bg-contain bg-center bg-no-repeat"
                style={{ backgroundImage: `url(${brandLogoUrl})` }}
              />
            ) : null}
            {brandName}
          </Link>
          <Link href="/sign-in" className="text-sm text-muted hover:text-foreground">
            {signIn}
          </Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col px-4 py-12">{children}</main>
    </div>
  );
}

const COPY = {
  es: {
    signIn: "Iniciar sesión",
    notFound: "Enlace no encontrado",
    notFoundBody: "Pide a quien te invitó un enlace nuevo.",
    expired: "Enlace expirado",
    expiredBody: "Pide a quien te invitó que genere uno nuevo.",
    used: "Enlace ya utilizado",
    usedBody: "Este enlace ya conectó un número.",
    panel: "Ir a mi panel",
    invite: "Invitación",
    title: "Conecta tu WhatsApp Business",
    invited: (brand: string, tenant: string, inviter?: string | null) =>
      `${inviter ? `${inviter} te invitó` : "Te invitaron"} a conectar ${tenant} a ${brand}. Vas a crear tu propia cuenta y verás tu panel de monitoreo.`,
    steps: [
      ["Crea tu cuenta", "Solo necesitas un correo. Tu cuenta queda separada de la del desarrollador."],
      ["Conecta el número", "Se abre el flujo oficial de Meta con WhatsApp Coexistence."],
      ["Usa tu panel", "Estado, calidad, plantillas, alertas y eventos de tu conexión."],
    ],
    create: "Crear cuenta y continuar",
    already: "¿Ya tienes cuenta?",
    signInLink: "Inicia sesión",
    terms: "Al continuar aceptas los términos y la política de privacidad.",
    connect: "Conectar WhatsApp",
    connecting: "Creando sesión…",
    hint: "Se abrirá la ventana oficial de EasyCoexistence con el registro de Meta.",
  },
  en: {
    signIn: "Sign in",
    notFound: "Link not found",
    notFoundBody: "Ask the person who invited you for a new link.",
    expired: "Link expired",
    expiredBody: "Ask the person who invited you to create a new one.",
    used: "Link already used",
    usedBody: "This link already connected a number.",
    panel: "Go to my panel",
    invite: "Invitation",
    title: "Connect your WhatsApp Business",
    invited: (brand: string, tenant: string, inviter?: string | null) =>
      `${inviter ? `${inviter} invited you` : "You were invited"} to connect ${tenant} to ${brand}. You will create your own account and see your monitoring panel.`,
    steps: [
      ["Create your account", "You only need an email. Your account stays separate from the developer's."],
      ["Connect the number", "The official Meta flow with WhatsApp Coexistence opens."],
      ["Use your panel", "Status, quality, templates, alerts and events for your connection."],
    ],
    create: "Create account and continue",
    already: "Already have an account?",
    signInLink: "Sign in",
    terms: "By continuing you accept the terms and privacy policy.",
    connect: "Connect WhatsApp",
    connecting: "Creating session…",
    hint: "The official EasyCoexistence window will open with the Meta registration.",
  },
};

export default async function OnboardingPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const found = await findOnboardingLink(token);

  if (!found) {
    const text = COPY.es;
    return (
      <Shell brandName="Coexis" signIn={text.signIn}>
        <div className="card p-8 text-center">
          <h1 className="font-display text-xl font-semibold">{text.notFound}</h1>
          <p className="mt-2 text-sm text-muted">{text.notFoundBody}</p>
        </div>
      </Shell>
    );
  }

  const { link, tenant, accountName } = found;
  const settings = await getAccountSettings(link.accountId, accountName);
  const lang = query.lang === "en" || query.lang === "es" ? query.lang : settings.defaultLocale === "en" ? "en" : "es";
  const text = COPY[lang];
  const brandName = settings.brandName || accountName || "Coexis";

  if (linkIsExpired(link)) {
    return (
      <Shell brandName={brandName} brandLogoUrl={settings.brandLogoUrl} signIn={text.signIn}>
        <div className="card p-8 text-center">
          <h1 className="font-display text-xl font-semibold">{text.expired}</h1>
          <p className="mt-2 text-sm text-muted">{text.expiredBody}</p>
        </div>
      </Shell>
    );
  }

  if (link.usedAt) {
    return (
      <Shell brandName={brandName} brandLogoUrl={settings.brandLogoUrl} signIn={text.signIn}>
        <div className="card p-8 text-center">
          <h1 className="font-display text-xl font-semibold">{text.used}</h1>
          <p className="mt-2 text-sm text-muted">{text.usedBody}</p>
          <Link href="/app" className="btn-primary mt-4">
            {text.panel}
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
    <Shell brandName={brandName} brandLogoUrl={settings.brandLogoUrl} signIn={text.signIn}>
      <div className="card p-8">
        <span
          className="badge border-transparent text-white"
          style={{ backgroundColor: settings.brandColor }}
        >
          {text.invite}
        </span>
        <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight">{text.title}</h1>
        <p className="mt-2 text-sm text-muted">
          {settings.intro || text.invited(brandName, tenant.name, accountName)}
        </p>

        <div className="mt-6 grid gap-3 text-sm">
          {text.steps.map(([title, body], index) => (
            <div key={title} className="flex gap-3 rounded-xl border border-border p-3">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: settings.brandColor }}
              >
                {index + 1}
              </span>
              <div>
                <p className="font-medium">{title}</p>
                <p className="text-muted">{body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6">
          {userId ? (
            <OnboardingConnect
              token={token}
              color={settings.brandColor}
              cta={text.connect}
              loadingLabel={text.connecting}
              hint={text.hint}
            />
          ) : (
            <>
              <Link
                href={`/sign-up?redirect_url=${encodeURIComponent(redirect)}`}
                className="btn-primary w-full py-3"
                style={{ backgroundColor: settings.brandColor }}
              >
                {text.create}
              </Link>
              <p className="mt-3 text-center text-sm text-muted">
                {text.already}{" "}
                <Link
                  href={`/sign-in?redirect_url=${encodeURIComponent(redirect)}`}
                  className="text-accent hover:underline"
                >
                  {text.signInLink}
                </Link>
              </p>
            </>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>{text.terms}</span>
          <span className="flex gap-3">
            {settings.supportEmail && (
              <a href={`mailto:${settings.supportEmail}`} className="hover:text-foreground">
                {settings.supportEmail}
              </a>
            )}
            {settings.website && (
              <a href={settings.website} target="_blank" rel="noreferrer" className="hover:text-foreground">
                {settings.website.replace(/^https?:\/\//, "")}
              </a>
            )}
          </span>
        </div>
      </div>
    </Shell>
  );
}
