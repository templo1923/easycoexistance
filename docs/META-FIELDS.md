# Radiografía — campos de Meta a consultar

Se usan con el **token del cliente** (`credentials.access_token`) contra `credentials.graph_api_base`
(normalmente `https://graph.facebook.com/v25.0`). Si `token_ready=false`, no hay token: el panel
muestra solo lo que da Easy y pide reconectar.

> Nota: el token viene con scopes limitados a los activos del cliente. Algunos campos pueden devolver
> error de permisos; el panel debe degradar con gracia (mostrar lo disponible, no romper).

## Número (`GET /{phone_number_id}?fields=...`)

| Campo | Uso en el panel |
|---|---|
| `id` | Phone Number ID |
| `display_phone_number` | Número visible |
| `verified_name` | Nombre para mostrar |
| `status` | `CONNECTED` / `FLAGGED` / `RESTRICTED` / `PENDING` / `OFFLINE` |
| `quality_rating` | Semáforo `GREEN` / `YELLOW` / `RED` |
| `name_status` | `APPROVED`, `PENDING_REVIEW`, `DECLINED`, `EXPIRED`, `NONE` |
| `code_verification_status` | `VERIFIED` / `NOT_VERIFIED` |
| `platform_type` | `CLOUD_API` (coexistence) |
| `account_mode` | `LIVE` / `SANDBOX` |
| `is_pin_enabled` | PIN de dos pasos |
| `is_official_business_account` | Insignia oficial |
| `messaging_limit_tier` | `TIER_1K` / `TIER_10K` / `TIER_100K` / `TIER_UNLIMITED` |
| `throughput` | `{ level: STANDARD | HIGH }` |
| `health_status` | `{ can_send_message, entities[] }` (detalle de bloqueo) |
| `last_onboarded_time` | Fecha de conexión |
| `owner_business_info` | `{ id, name }` del portafolio |
| `certificate` | Solo on-premise (no aplica a Coexistence) |

## WABA (`GET /{waba_id}?fields=...`)

| Campo | Uso |
|---|---|
| `id` | WABA ID |
| `name` | Nombre del WABA |
| `currency` | Moneda de facturación |
| `timezone_id` | Zona horaria |
| `message_template_namespace` | Namespace de plantillas |
| `account_review_status` | `APPROVED` / `PENDING` / `REJECTED` |
| `business_verification_status` | Verificación de empresa |
| `ownership_type` | Titularidad del WABA |
| `primary_funding_id` | Método de pago (ID) |
| `subscribed_apps` | Apps suscritas (solo lectura) |
| `phone_numbers` | Números del WABA |

## Plantillas (`GET /{waba_id}/message_templates?fields=...`)

`id, name, language, category, status, components, quality_score, rejected_reason, previous_category, parameter_format`

- `status`: `APPROVED`, `PENDING`, `REJECTED`, `PAUSED`, `DISABLED`, `IN_APPEAL`, `LIMIT_EXCEEDED`.
- `quality_score.score`: `GREEN` / `YELLOW` / `RED`.
- `rejected_reason`: motivo del rechazo (traducir a español en UI).
- **El estado no llega por webhook**: se actualiza con polling (`/api/cron/sync`).
- Un nombre borrado no se puede reutilizar por 30 días.

## Perfil de negocio (`GET /{phone_number_id}/whatsapp_business_profile?fields=...`)

`about, address, description, email, profile_picture_url, websites, vertical`

## Usuarios bloqueados (`GET /{phone_number_id}/block_users`)

Lista de números bloqueados por la empresa.

## Analytics (por validar, NO en v1)

Meta tiene endpoints de analytics de conversaciones/plantillas, pero:
- el modelo de cobro por mensaje (2026) limita los datos de costo;
- el costo por plantilla no se expone de forma fiable;
- puede requerir permisos extra.

Se deja fuera de v1 y se valida con el token real antes de prometer nada.

---

## Mapeo Easy vs Meta (quién manda)

| Dato | Fuente preferida |
|---|---|
| `status` conexión | Easy (`connected`/`degraded`/`disconnected`/...) |
| `sending_health` + `sending_block_code` | Easy (agregado y con código) |
| `quality_rating` | Meta (más fresco) o Easy |
| `messaging_tier` | Meta o Easy |
| `token_ready` | Easy |
| `webhook_url` / `inbound_mode` | Easy |
| Timeline de incidentes | Easy `/connections/{id}/events` |
| Plantillas, perfil, bloqueados | Meta |
