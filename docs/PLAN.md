# Coexis Panel — Plan de arquitectura (v1)

Panel multi-tenant de conexiones WhatsApp construido **sobre la Partner API de EasyCoexistence** (Coexistence) y, como proveedor adicional, **OpenBSP** (WhatsApp dedicado y coexistencia).
Modelo "control plane message-blind": gestionamos conexiones, salud, plantillas y credenciales, pero **nunca**
el contenido de los mensajes. Los mensajes van Meta -> panel del cliente.

---

## 1. Alcance aprobado

### Entra
- Landing pública + registro con Google (Clerk).
- Crear conexión con Easy (hosted connect link) y volver a nuestro dominio.
- Panel privado por cliente con sus conexiones.
- Por conexión: Resumen, Salud, Plantillas, Webhook + Credenciales, Historial + Alertas.
- Secciones globales: Inicio, Conexiones, Plantillas, Alertas, Cuenta y pago, Ayuda.
- Radiografía del WABA/número usando el token del cliente contra **Meta Graph API**.

### NO entra (v1)
- Inbox / CRM / ver texto de mensajes.
- Enviar mensajes (eso lo hace el panel del cliente).
- Analytics de mensajes (recibidos/entregados/leídos/costo por plantilla).
- Números "dedicados / solo API" por Easy (solo Coexistence); los dedicados y la coexistencia por WhatsApp se cubren con el proveedor OpenBSP.
- White-label del popup de Meta (siempre dice EasyCoexistence).

---

## 2. Correcciones frente a la hoja de ruta original

1. **Pestaña "Mensajes" eliminada.** Easy no ve mensajes y Meta los entrega directo al panel del cliente.
   Se reemplaza por **"Envío y calidad"** (solo `sending_health`, `sending_block_code`, `quality_rating`,
   `messaging_tier`, eventos de estado).
2. **"Última entrega del webhook OK/Fallando" no existe.** Solo se puede hacer un *ping* manual al endpoint.
3. **No hay `whsec_`** para webhooks directos. Solo aplica a `managed` forwarding, relay de canales y eventos.
4. **Sin analítica por plantilla** en v1 (no fiable en Easy/Meta). Solo estado y calidad de la plantilla.
5. **Sin "App ID"** en la conexión: el token pertenece a la app de Easy. Son 4 datos: Phone ID, WABA ID, número, Token.
6. **Tipo de conexión**: `coexistence` para Easy; en OpenBSP `existing_phone_number` = `coexistence` y `new_phone_number`/`only_waba` = `dedicated`.
7. **Contador de 14 días aproximado**: no existe "última apertura de la app"; se estima con `connected_at`
   y el evento `connection.disconnected` / `PRIMARY_INACTIVITY`.
8. **Tiers reales**: `TIER_1K`, `TIER_10K`, `TIER_100K`, `TIER_UNLIMITED`.
9. **`redirect_url` obligatorio y dinámico** en `POST /connect-sessions`.
10. **`webhook_url` en la sesión** se aplica al conectar y dispara handshake + import de historial (1 vez, <24h).

---

## 3. Stack

| Capa | Elección |
|---|---|
| Framework | Next.js 15 (App Router) + TypeScript |
| Hosting | Vercel |
| Auth | Clerk (Google) |
| DB | Postgres (Supabase o Neon) + Drizzle ORM |
| UI | Tailwind + shadcn/ui |
| Cifrado | AES-256-GCM a nivel app para `verify_token` |
| Jobs | Vercel Cron (`/api/cron/sync`) |
| Billing | Stripe (fase 5) |

---

## 4. Estructura del proyecto

```
coexis-panel/
  docs/            PLAN.md, ENDPOINTS.md, META-FIELDS.md
  db/              schema.sql
  src/
    app/
      (marketing)/ landing, pricing, ayuda
      (auth)/      sign-in, sign-up (Clerk)
      (panel)/     dashboard, conexiones, plantillas, alertas, cuenta
      api/         route handlers (ver ENDPOINTS.md)
    lib/
      easy.ts      cliente Partner API (server-only)
      meta.ts      cliente Graph API con token del cliente
      crypto.ts    AES-256-GCM
      db/          drizzle schema + queries
      alerts.ts    reglas de alertas
    components/    UI
```

---

## 5. Flujo de conexión (corregido)

1. Usuario autenticado entra a **Conectar número** o abre un enlace de onboarding.
2. Pide **obligatoriamente** `webhook_url` + `verify_token` del panel del cliente. Coexis no recibe mensajes.
   El developer puede precargarlos en el enlace de onboarding; el cliente confirma o cambia.
3. Backend `POST /api/connect/session` / `POST /api/onboarding/[token]/session`:
   - valida URL HTTPS pública y token >= 8
   - genera `external_ref = acct_<accountIdCorto>_<slug>`
   - llama Easy `POST /connect-sessions` con `redirect_url = https://<dominio>/...` y el webhook
   - devuelve `{ url }`
4. Frontend redirige a `url` (hosted de Easy).
5. Vuelve a `/app/connect/return` o `/onboarding/[token]/return`.
6. Backend finaliza:
   - `GET /connect-sessions/{id}` -> valida `status=connected`
   - `GET /connections/{id}?credentials=1` -> guarda IDs y datos
   - crea fila en `connections` con el webhook y token cifrado
7. Panel muestra la radiografía.

> **OpenBSP (proveedor adicional):** el flujo directo/onboarding crea un token de onboarding en OpenBSP (`provider: "openbsp"`) y devuelve la URL `https://web.openbsp.dev/onboard/<service>/<id>`. El frontend abre esa URL en una ventana emergente y sondea `finalize` hasta que el webhook `organizations_addresses` (firmado con Standard Webhooks) o el polling REST crea la conexión. Solo se habilita `service = whatsapp` por ahora.

> Si el cliente conecta sin `webhook_url`, se puede aplicar luego, pero se pierde el import de historial
> (Meta solo lo hace 1 vez dentro de 24h). Por eso el onboarding lo exige antes de abrir Meta.

---

## 6. Aislamiento multi-tenant (crítico)

- Una sola `ec_live_` key = **una cuenta Easy** con los números de **todos** los clientes.
- Toda consulta se filtra por `account_id` y se valida contra `external_ref`.
- `external_ref` es único y no adivinable.
- `verify_token` cifrado; **no** se guarda `access_token` (se pide con `credentials=1` cuando se necesita).
- Si se filtra la key de Easy, se comprometen todos los clientes: rotación y secretos solo en servidor.

---

## 7. Límites y reglas de Easy a respetar

- 50 sesiones abiertas por cuenta; 100 nuevas por hora.
- Límite de onboarding de Meta es **app-wide compartido**.
- Sesiones expiran en 1 hora.
- Eventos: firmados con `X-EC-Signature`, reintentos ~1 día, deduplicar por `id`.
- `PUT /connections/{id}/webhook` hace handshake inmediato; si el panel del cliente está caído -> `meta_rejected`.
- Status de plantillas no llega por webhook -> polling.
- Al desconectar (14 días inactivo) llega `connection.disconnected` con `PRIMARY_INACTIVITY`.

---

## 8. Fases

- **Fase 1 (ahora):** auth + crear conexión + panel mínimo (Resumen, Salud, Webhook, Credenciales, Historial).
- **Fase 2:** plantillas (listar, preview, crear, sincronizar, polling).
- **Fase 3:** envío y calidad + alertas + radiografía ampliada de Meta.
- **Fase 4:** cuenta y pago (Stripe) + demo/garantía.
- **Fase 5:** pulido UI, móvil, ayuda.

---

## 9. Variables de entorno

```
# Easy
EASYCOEXISTENCE_API_KEY=ec_live_...
EASY_BASE_URL=https://easycoexistence.com/api/v1

# OpenBSP (opcional; WhatsApp dedicado y coexistencia)
OPENBSP_BASE_URL=https://nheelwshzbgenpavwhcy.supabase.co
OPENBSP_PUBLISHABLE_KEY=
OPENBSP_API_KEY=
OPENBSP_ORG_ID=
OPENBSP_WEBHOOK_SECRET=
OPENBSP_DASHBOARD_URL=https://web.openbsp.dev
META_GRAPH_BASE_URL=https://graph.facebook.com/v21.0

# App
APP_URL=https://<dominio>
ENCRYPTION_KEY=<32 bytes base64>

# DB (Supabase o Neon)
DATABASE_URL=postgres://...

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
CLERK_SECRET_KEY=sk_...

# Stripe (fase 4)
STRIPE_SECRET_KEY=sk_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

---

## 10. Lo que necesito de ti

1. Proyecto **Supabase/Neon** creado -> `DATABASE_URL`.
2. App en **Clerk** -> publishable key + secret key.
3. Tu **Easy API key** (`ec_live_...`) — no la pegues en el chat; va en `.env.local` y en Vercel.
4. Confirmar **dominio** (o usar el de Vercel al inicio).
5. Un **número de prueba** y acceso al panel destino para probar el webhook.
