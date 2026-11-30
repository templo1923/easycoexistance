# Coexis Panel

Panel multi-tenant de conexiones WhatsApp (Coexistence) sobre la Partner API de EasyCoexistence.
Los mensajes van directo de Meta al panel del cliente: este proyecto nunca los ve.

## Stack

Next.js 15 · TypeScript · Tailwind · Clerk · Drizzle ORM · Postgres (Supabase) · Vercel.

## Puesta en marcha

### 1. Supabase

1. Crea un proyecto en https://supabase.com.
2. Ve a **Project Settings → Database → Connection string → URI**.
3. Copia la cadena del **pooler** (puerto `6543`) y reemplaza `[YOUR-PASSWORD]`.
   - Para Drizzle con `postgres.js` funciona con `?pgbouncer=true` o sin él; el cliente ya usa `prepare: false`.
4. Opcional: ejecuta `db/schema.sql` en el **SQL Editor** o usa `npm run db:push`.

### 2. Clerk

1. Crea una app en https://dashboard.clerk.com.
2. Activa **Google** en Social connections.
3. Copia `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` y `CLERK_SECRET_KEY`.

### 3. Variables de entorno

Copia `.env.example` a `.env.local` y completa:

```bash
cp .env.example .env.local
```

Genera la clave de cifrado:

```bash
openssl rand -base64 32
```

### 4. Base de datos

```bash
npm install
npm run db:push     # crea las tablas
```

### 5. Desarrollo

```bash
npm run dev
```

Abre http://localhost:3000.

### 6. Vercel

1. Importa el repo en Vercel.
2. Agrega las mismas variables de entorno (más `APP_URL` con el dominio final).
3. Configura el **Events URL** de Easy apuntando a `https://<dominio>/api/webhooks/easy`.
   Easy devuelve un `signing_secret` una sola vez: guárdalo en `EASY_EVENTS_SECRET`.
4. El cron de `vercel.json` sincroniza cada 6 horas (requiere `CRON_SECRET`).

## Flujo

1. El usuario crea cuenta (Clerk) y paga (fase 4).
2. En `/app/conectar` define webhook + verify token de **su** panel (opcional).
3. Se crea una sesión en Easy y se redirige al hosted connect link.
4. Al volver a `/app/connect/return` se guarda la conexión y sus credenciales.
5. El panel muestra la radiografía del número.

## Conexión ya existente en Easy

Si ya tienes un número conectado en Easy (creado desde el dashboard, sin `external_ref`),
entra a **Conexiones → Importar existente**. El backend lista `GET /connections` y adopta
las que no estén en la base de datos, asignándolas a tu cuenta.

> Nota: en producción con varios clientes, cada conexión se asigna a la cuenta que la creó.
> La adopción es para migrar tus números actuales, no para exponer los de otros.

## Seguridad

- La API key de Easy y los tokens nunca llegan al navegador.
- `verify_token` se guarda cifrado (AES-256-GCM con `ENCRYPTION_KEY`).
- El `access_token` no se guarda: se pide a Easy con `credentials=1` cuando se necesita.
- Todas las rutas validan la cuenta del usuario y la propiedad de la conexión.

## Pendiente (siguientes fases)

- Crear plantillas desde el panel (UI) — el endpoint ya existe.
- Alertas con acciones y notificaciones.
- Stripe (pago por conexión) y demo/garantía.
- Pulido de UI y móvil.
