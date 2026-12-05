# Coexis Panel1 

Panel multi-tenant de conexiones WhatsApp (Coexistence) sobre la Partner API de EasyCoexistence.
Los mensajes van directo de Meta al panel del cliente: este proyecto nunca los ve.

## Stack

Next.js 15 · TypeScript · Tailwind · Clerk · Drizzle ORM · Postgres (Supabase) · Vercel.

## Puesta en marcha

### 1. Supabase

1. Crea un proyecto en https://supabase.com.
2. Ve a **Project Settings → Database → Connection string → URI**.
3. Copia la cadena del **pooler** (puerto `6543`) y reemplaza `[YOUR-PASSWORD]`.
   - El cliente ya usa `prepare: false`, que es lo que necesita el transaction pooler.
4. En el **SQL Editor**, ejecuta **todas** las migraciones de `db/migrations/` en orden
   (`0000` a `0005`). No saltes ninguna.

### 2. Clerk

1. Crea una app en https://dashboard.clerk.com (tipo **Consumer**).
2. Activa **Google** en Social connections.
3. Copia `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` y `CLERK_SECRET_KEY`.
4. Desactiva **Attack protection → Bot protection** para evitar la pantalla negra de `protect-check`.

### 3. Variables de entorno

Copia `.env.example` a `.env.local` y completa. En Vercel agrega las mismas:

```
EASYCOEXISTENCE_API_KEY
EASY_BASE_URL
APP_URL
PARTNER_NAME            # nombre legal/fijo que se muestra en Meta/Easy
ENCRYPTION_KEY
CRON_SECRET             # obligatorio; Vercel Cron lo usa como Bearer
ADMIN_EMAILS            # tu correo, separado por coma si hay varios
DATABASE_URL
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
CLERK_SECRET_KEY
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/app
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/app
EASY_EVENTS_SECRET      # obligatorio; sin él se rechazan los eventos de Easy
```

Genera la clave de cifrado:

```bash
openssl rand -base64 32
```

### 4. Desarrollo

```bash
npm install
npm run dev
```

Abre http://localhost:3000.

### 5. Vercel

1. Importa el repo en Vercel (root del repo, sin subcarpeta).
2. Agrega las variables de entorno y **redeploy**.
3. Configura el **Events URL** de Easy apuntando a `https://<dominio>/api/webhooks/easy`.
   Easy devuelve un `signing_secret` una sola vez: guárdalo en `EASY_EVENTS_SECRET`.
4. `vercel.json` deja el cron **diario** (plan Hobby). Para cada 6h usa un cron externo
   (cron-job.org) con `Authorization: Bearer <CRON_SECRET>`.

## Cuentas y aislamiento (multi-tenant)

- Clerk entrega un `userId`. La tabla `accounts` lo mapea 1:1 (`owner_user_id`, índice único)
  y se crea sola en el primer login.
- Cada `connection` pertenece a un `account_id`.
- Los listados filtran por cuenta y `requireConnection()` valida el dueño antes de leer,
  editar, sincronizar, ver credenciales o borrar. Si otro usuario abre una URL directa recibe 404.
- **Importar existente**: un usuario normal solo puede adoptar conexiones cuyo `external_ref`
  tenga su prefijo (`acct_<8>_`). El admin (`ADMIN_EMAILS`) puede adoptar cualquiera.
- El admin puede ver todas las cuentas con el switch "Ver todas las cuentas" en Conexiones y Alertas.
- El webhook público `/api/webhooks/easy` solo actualiza por `easy_connection_id` enviado por Easy.

## Webhook del cliente final

- Coexis **no recibe ni guarda mensajes**. Meta los entrega directo al panel del cliente.
- En **Conectar número** y en el onboarding, la URL HTTPS del panel y el `verify_token` son **obligatorios**.
- El endpoint del cliente debe responder el challenge de Meta (`GET`) y recibir mensajes (`POST`).
- Si el developer precarga la URL/token en el enlace, el cliente puede confirmarlos o cambiarlos.
- Configurar el webhook después de conectar funciona para mensajes nuevos, pero pierde el import
  de historial que Meta hace una sola vez dentro de las primeras 24h.

## Login

- Registro abierto: cualquiera puede crear cuenta con Google.
- Sin sesión, las páginas van a `/sign-in` (no al hosted de Clerk) y las APIs responden 401.
- Si el correo no existe, Clerk muestra "no encontramos tu cuenta" con enlace a crear cuenta.

## Plantillas

Solo se listan, ordenan y eliminan (no se crean desde el panel).
Eliminar borra la plantilla en Meta usando `hsm_id`; si no, por `name`. El cache local se poda
en cada sincronización.

## Seguridad

- La API key de Easy y los tokens nunca llegan al navegador.
- `verify_token` se guarda cifrado (AES-256-GCM con `ENCRYPTION_KEY`).
- El `access_token` no se guarda: se pide a Easy con `credentials=1` cuando se necesita.
- Rotar claves que hayan estado en el repo o en chats.

## Pendiente (siguientes fases)

- Acciones de alertas (resolver/silenciar) y notificaciones.
- Stripe (pago por conexión), demo y garantía.
- Página de precios, dominio propio y pulido móvil.
