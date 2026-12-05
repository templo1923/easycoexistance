---
name: coexis-launch-check
description: Use when validating a Coexis deploy or debugging WhatsApp webhook, onboarding, environment, build, cron or Easy events failures. Trigger on Coexis, ENCRYPTION_KEY, CRON_SECRET, EASY_EVENTS_SECRET, onboarding webhook, verify_token, /api/webhooks/easy or npm run build.
---

# Coexis Launch Check

Validación repetible antes de desplegar o cuando una conexión, webhook u onboarding falla.

## 1. Contexto

Leer `AGENTS.md` y revisar `git status`. No imprimir secretos ni valores de `.env`.

## 2. Variables

Comprobar que existen los nombres, sin mostrar valores:

- `DATABASE_URL`
- `EASYCOEXISTENCE_API_KEY`
- `APP_URL` (HTTPS en producción)
- `ENCRYPTION_KEY` (32 bytes base64, estable)
- `CRON_SECRET`
- `EASY_EVENTS_SECRET`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `PARTNER_NAME`
- `ADMIN_EMAILS` (si aplica)

Validaciones:

- `ENCRYPTION_KEY` debe decodificar a 32 bytes.
- `APP_URL` no debe ser localhost en producción.
- `CRON_SECRET` vacío hace que `/api/cron/sync` devuelva 503.
- `EASY_EVENTS_SECRET` vacío hace que `/api/webhooks/easy` rechace eventos.
- `EASY_EVENTS_SECRET` es el signing secret de Easy, no el verify token del panel del cliente.

## 3. Build

Correr con valores dummy, nunca con secretos reales:

```powershell
$env:DATABASE_URL='postgres://user:pass@localhost:5432/db'; $env:EASYCOEXISTENCE_API_KEY='ec_test_dummy'; $env:ENCRYPTION_KEY='MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY='; $env:NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY='pk_test_Y2xlcmsuZXhhbXBsZS5jb20k'; $env:CLERK_SECRET_KEY='sk_test_dummy'; $env:APP_URL='https://example.com'; $env:PARTNER_NAME='Coexis'; $env:CRON_SECRET='test'; $env:EASY_EVENTS_SECRET='test'; npm run build
```

Debe terminar con las 42 rutas y sin errores de tipos.

## 4. Webhook del cliente

Verificar:

- Flujo directo (`/api/connect/session`) y onboarding (`/api/onboarding/[token]/session`) exigen URL HTTPS y verify token >= 8.
- La URL se valida con `isValidWebhookUrl` de `src/lib/webhook.ts`.
- El token se guarda cifrado; no se devuelve en listados.
- El onboarding usa la URL/token precargados por el developer o los que confirme el cliente.
- Coexis no recibe mensajes: el endpoint es el panel del cliente.
- Si el webhook se configura después de conectar, se pierde el import de historial de Meta.

## 5. Easy events y cron

- Events URL de Easy: `https://<dominio>/api/webhooks/easy`.
- La firma esperada es `X-EC-Signature` con `EASY_EVENTS_SECRET`.
- Vercel Cron llama `/api/cron/sync` con `Authorization: Bearer <CRON_SECRET>`.
- Si no hay `EASY_EVENTS_SECRET`, los eventos se descartan; si no hay `CRON_SECRET`, el cron falla.

## 6. Multi-tenant

- Developer ve conexiones de sus tenants en modo lectura.
- Credenciales, reconexión y eliminación de conexiones de tenant están bloqueadas para el developer.
- Todo listado/consulta debe filtrar por `accountId` o por tenants propios.
- Admin global solo vía `ADMIN_EMAILS`.

## 7. Cierre

Reportar:

- Variables faltantes o inválidas.
- Resultado del build.
- Fallos de webhook/onboarding/eventos.
- Si falta prueba E2E con número real y endpoint vivo.

No cambiar código ni configuración sin pedirlo.
