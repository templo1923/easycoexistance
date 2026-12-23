import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { findOnboardingLink, linkIsExpired } from "@/lib/developer";
import { getAccountSettings } from "@/lib/settings";
import { decrypt } from "@/lib/crypto";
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
          <Link
            href="/"
            className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight"
          >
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
      `${inviter ? `${inviter} te invitó` : "Te invitaron"} a conectar ${tenant} a ${brand}. Coexis monitorea la conexión; los mensajes llegan a tu propio panel.`,
    steps: [
      ["Crea tu cuenta", "Solo necesitas un correo. Tu cuenta queda separada de la del desarrollador."],
      ["Configura tu webhook", "Coexis no recibe mensajes. Necesitas la URL HTTPS de tu panel donde WhatsApp los entregará."],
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
    webhook: {
      title: "Webhook de tu panel",
      notice:
        "Coexis no recibe ni guarda los mensajes. Indica la URL HTTPS de tu panel; sin ella, WhatsApp no tendrá dónde entregarlos.",
      url: "URL del webhook",
      urlPlaceholder: "https://tu-panel.com/api/whatsapp/webhook",
      token: "Verify token",
      tokenPlaceholder: "Mínimo 8 caracteres",
      prefilled: "Precargado por quien te invitó. Puedes cambiarlo.",
      help: "Tu endpoint debe responder el challenge de Meta y recibir los mensajes por POST.",
      requiredUrl: "Falta la URL de tu panel.",
      invalidUrl: "La URL debe ser HTTPS, pública y válida.",
      invalidToken: "El verify token debe tener al menos 8 caracteres.",
    },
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
      `${inviter ? `${inviter} invited you` : "You were invited"} to connect ${tenant} to ${brand}. Coexis monitors the connection; messages go to your own panel.`,
    steps: [
      ["Create your account", "You only need an email. Your account stays separate from the developer's."],
      ["Configure your webhook", "Coexis does not receive messages. You need the HTTPS URL of your panel where WhatsApp will deliver them."],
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
    webhook: {
      title: "Your panel webhook",
      notice:
        "Coexis does not receive or store messages. Enter the HTTPS URL of your panel; without it, WhatsApp has nowhere to deliver them.",
      url: "Webhook URL",
      urlPlaceholder: "https://your-panel.com/api/whatsapp/webhook",
      token: "Verify token",
      tokenPlaceholder: "At least 8 characters",
      prefilled: "Pre-filled by the person who invited you. You can change it.",
      help: "Your endpoint must answer Meta's challenge and receive messages via POST.",
      requiredUrl: "Enter your panel URL.",
      invalidUrl: "The URL must be a valid public HTTPS URL.",
      invalidToken: "The verify token must be at least 8 characters.",
    },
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
  const isOpenBsp = link.provider === "openbsp";
  const settings = await getAccountSettings(link.accountId, accountName);
  const lang =
    query.lang === "en" || query.lang === "es"
      ? query.lang
      : settings.defaultLocale === "en"
        ? "en"
        : "es";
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

  let defaultVerifyToken = "";
  if (link.webhookVerifyTokenEnc) {
    try {
      defaultVerifyToken = decrypt(link.webhookVerifyTokenEnc);
    } catch {
      defaultVerifyToken = "";
    }
  }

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
                <p className="text-muted">
                  {isOpenBsp && index === 2
                    ? lang === "en"
                      ? "The OpenBSP flow for WhatsApp opens (dedicated or coexistence)."
                      : "Se abre el flujo de OpenBSP para WhatsApp (dedicado o coexistencia)."
                    : body}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6">
          {userId ? (
            <Suspense fallback={<p className="text-sm text-muted">Cargando…</p>}>
              <OnboardingConnect
                token={token}
                provider={isOpenBsp ? "openbsp" : "easy"}
                color={settings.brandColor}
                cta={text.connect}
                loadingLabel={text.connecting}
                hint={
                  isOpenBsp
                    ? lang === "en"
                      ? "The OpenBSP window will open to register your WhatsApp number."
                      : "Se abrirá la ventana de OpenBSP con el registro de WhatsApp."
                    : text.hint
                }
                defaultWebhookUrl={link.webhookUrl || ""}
                defaultVerifyToken={defaultVerifyToken}
                copy={text.webhook}
              />
            </Suspense>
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
              <a
                href={settings.website}
                target="_blank"
                rel="noreferrer"
                className="hover:text-foreground"
              >
                {settings.website.replace(/^https?:\/\//, "")}
              </a>
            )}
          </span>
        </div>
      </div>
    </Shell>
  );
}