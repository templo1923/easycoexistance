# Mapa de endpoints — Coexis Panel

Todas las rutas viven en Next.js App Router (`src/app/api/...`). Todo lo que usa la key de Easy
o el token del cliente corre **solo en servidor**. Nunca se exponen secretos al navegador.

Leyenda: 🔒 requiere sesión Clerk + ownership de la conexión.

## Conexión

| Método | Ruta | Auth | Qué hace | Llamadas |
|---|---|---|---|---|
| POST | `/api/connect/session` | 🔒 | Crea una sesión de WhatsApp | Conector del servidor |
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
- Los errores de los conectores se devuelven con un mensaje general y el estado HTTP.
- `meta_rejected` al aplicar webhook -> se devuelve al UI con el mensaje de Meta.
- `token_ready=false` -> el UI muestra "Reconectar", no intenta Graph API.
- `access_token` nunca se guarda ni se devuelve en listados; solo en `/credentials` bajo demanda.

## Configuración de la cuenta

| Método | Ruta | Auth | Qué hace |
|---|---|---|---|
| GET | `/api/settings` | Sí | Configuración, destinos de alerta y entregas recientes |
| PUT | `/api/settings` | Sí | Marca, idiomas, soporte y web inicial de onboarding |
| GET | `/api/settings/alerts` | Sí | Lista destinos de alerta de la cuenta |
| POST | `/api/settings/alerts` | Sí | Añade Slack o webhook HTTPS |
| PATCH | `/api/settings/alerts/[id]` | Sí | Activa o pausa un destino |
| DELETE | `/api/settings/alerts/[id]` | Sí | Elimina un destino |
| POST | `/api/settings/alerts/[id]/test` | Sí | Envía una prueba al destino |
| GET | `/api/settings/lifecycle` | Sí | Webhook de ciclo de vida y últimas entregas |
| PUT | `/api/settings/lifecycle` | Sí | Guarda o elimina la URL; devuelve el secreto solo al crearlo |
| POST | `/api/settings/lifecycle/rotate` | Sí | Rota el secreto HMAC |
| POST | `/api/settings/lifecycle/test` | Sí | Envía un evento `ping` firmado |

## API pública v1

Requiere `Authorization: Bearer cx_live_...` y scopes. Los endpoints de lectura no exponen tokens.

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/v1/health` | Estado del servicio y de la clave |
| GET | `/api/v1/connections` | Conexiones del developer |
| GET | `/api/v1/connections/[id]` | Detalle de una conexión |
| GET | `/api/v1/tenants` | Clientes finales |
| GET | `/api/v1/tenants/[id]` | Detalle de un cliente final |
| GET | `/api/v1/tenants/[id]/connections` | Conexiones de un cliente final |
| GET/POST | `/api/v1/tenants/[id]/onboarding-link` | Consulta o crea enlace de onboarding |
| GET | `/api/v1/events` | Eventos recientes de conexión y alertas |

## Webhooks salientes

- Alertas del cliente final: Slack o webhook JSON por cuenta, desde Configuración.
- Ciclo de vida del developer: `POST` a la URL configurada, con headers
  `X-Coexis-Event`, `X-Coexis-Timestamp` y `X-Coexis-Signature-256`.
- Firma: `sha256=HMAC_SHA256(secret, timestamp + "." + rawBody)`.
- Eventos actuales: `connection.connected`, `alert.opened`, `alert.resolved`, `heartbeat`, `ping`.
- No incluyen contenido de mensajes ni access tokens.

## Conectores internos

- Las altas directas y enlaces nuevos usan OpenBSP para WhatsApp. El servidor puede elegir Easy con `WHATSAPP_CONNECTOR=easy`. Los enlaces y conexiones ya creados conservan su conector.
- `POST /api/connect/session` devuelve `url`, `sessionId` y `completion`. Con `completion: "poll"` el cliente sondea `GET /api/connect/finalize?session=...&completion=poll` hasta obtener `connectionId`. Con `completion: "return"` el registro vuelve al panel.
- Cuando el registro por enlace devuelve `completion: "poll"`, el cliente sondea `GET /api/onboarding/[token]/finalize?session=...`.
- `GET /api/connections/[id]/health` consulta el número, la cuenta y su estado de envío en Meta Graph API.
- `POST /api/webhooks/openbsp`: firma Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`), dedupe en `events_inbox` (`openbsp:<id>`) y upsert de la conexión por `extra.onboarding_token_id` (fallback `verify_token`/`callback_url`).
- `connections.provider` (`easy` | `openbsp`), `connectionType` (`coexistence` | `dedicated`), `openbspAddress` y `openbspService`; `easyConnectionId` es nullable.
- OpenBSP (WhatsApp): `flow_type = existing_phone_number` se guarda como `coexistence`; `new_phone_number`/`only_waba` como `dedicated`.
