# Mapa de endpoints — Coexis Panel

Todas las rutas viven en Next.js App Router (`src/app/api/...`). Todo lo que usa la key de Easy
o el token del cliente corre **solo en servidor**. Nunca se exponen secretos al navegador.

Leyenda: 🔒 requiere sesión Clerk + ownership de la conexión.

## Conexión

| Método | Ruta | Auth | Qué hace | Llamadas |
|---|---|---|---|---|
| POST | `/api/connect/session` | 🔒 | Crea sesión hosted de Easy | Easy `POST /connect-sessions` |
| GET | `/api/connect/session/[id]` | 🔒 | Estado de la sesión | Easy `GET /connect-sessions/{id}` |
| POST | `/api/connect/finalize` | 🔒 | Valida, guarda conexión y aplica webhook | Easy `GET /connect-sessions/{id}`, `GET /connections/{id}?credentials=1`, `PUT /connections/{id}/webhook` |
| POST | `/api/connect/cancel` | 🔒 | Marca sesión cancelada local | — |

## Conexiones

| Método | Ruta | Auth | Qué hace | Llamadas |
|---|---|---|---|---|
| GET | `/api/connections` | 🔒 | Lista conexiones de la cuenta | local + opcional Easy `GET /connections?external_ref=` |
| GET | `/api/connections/[id]` | 🔒 | Detalle | local |
| PATCH | `/api/connections/[id]` | 🔒 | Alias/notas locales | local |
| DELETE | `/api/connections/[id]` | 🔒 | Elimina (revoca en Easy) | Easy `DELETE /connections/{id}` |
| POST | `/api/connections/[id]/sync` | 🔒 | Refresca Easy + Meta | Easy `GET /connections/{id}`, Meta phone/WABA |
| GET | `/api/connections/[id]/health` | 🔒 | Radiografía de salud | Meta `GET /{phone_number_id}`, `GET /{waba_id}` |
| GET | `/api/connections/[id]/events` | 🔒 | Timeline | Easy `GET /connections/{id}/events` + local |
| GET | `/api/connections/[id]/credentials` | 🔒 | Devuelve los 4 datos (una vez) | Easy `GET /connections/{id}?credentials=1` |
| POST | `/api/connections/[id]/webhook` | 🔒 | Aplica/actualiza webhook | Easy `PUT /connections/{id}/webhook` |
| POST | `/api/connections/[id]/webhook/test` | 🔒 | Ping manual al endpoint | `POST <webhook_url>` |
| GET | `/api/connections/[id]/inbound` | 🔒 | Modo inbound | Easy `GET /connections/{id}/inbound` |
| PUT | `/api/connections/[id]/inbound` | 🔒 | Cambia modo inbound | Easy `PUT /connections/{id}/inbound` |
| GET | `/api/connections/[id]/profile` | 🔒 | Perfil de negocio | Meta `GET /{phone_number_id}/whatsapp_business_profile` |
| GET | `/api/connections/[id]/blocked-users` | 🔒 | Usuarios bloqueados | Meta `GET /{phone_number_id}/block_users` |

## Plantillas

| Método | Ruta | Auth | Qué hace | Llamadas |
|---|---|---|---|---|
| GET | `/api/connections/[id]/templates` | 🔒 | Lista (cache + Meta) | Meta `GET /{waba_id}/message_templates` |
| POST | `/api/connections/[id]/templates/sync` | 🔒 | Sincroniza a DB | Meta `GET /{waba_id}/message_templates` |
| POST | `/api/connections/[id]/templates` | 🔒 | Crea plantilla (revisión Meta) | Meta `POST /{waba_id}/message_templates` |
| DELETE | `/api/connections/[id]/templates/[name]` | 🔒 | Borra plantilla | Meta `DELETE /{waba_id}/message_templates?name=` |

## Global

| Método | Ruta | Auth | Qué hace |
|---|---|---|---|
| GET | `/api/overview` | 🔒 | Contadores, salud global, alertas de hoy |
| GET | `/api/alerts` | 🔒 | Alertas (filtro por conexión/tipo) |
| POST | `/api/alerts/[id]/ack` | 🔒 | Marca alerta vista |
| GET | `/api/billing` | 🔒 | Plan y conexiones pagadas (fase 4) |
| POST | `/api/billing/checkout` | 🔒 | Stripe Checkout (fase 4) |

## Webhooks entrantes

| Método | Ruta | Auth | Qué hace |
|---|---|---|---|
| POST | `/api/webhooks/easy` | firma `X-EC-Signature` | Eventos de Easy; dedupe por `id`; encola procesamiento |
| POST | `/api/webhooks/stripe` | firma Stripe | Eventos de pago (fase 4) |

## Cron

| Método | Ruta | Auth | Qué hace |
|---|---|---|---|
| GET | `/api/cron/sync` | `CRON_SECRET` | Refresca conexiones, salud y plantillas; genera alertas |

---

## Reglas transversales

- Toda ruta 🔒 valida `account_id` del usuario y que la conexión le pertenezca.
- Errores de Easy: `{ "error": { "code", "message" } }` -> se normalizan a `{ error, code }`.
- `meta_rejected` al aplicar webhook -> se devuelve al UI con el mensaje de Meta.
- `token_ready=false` -> el UI muestra "Reconectar", no intenta Graph API.
- `access_token` nunca se guarda ni se devuelve en listados; solo en `/credentials` bajo demanda.
