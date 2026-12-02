# Colector local de LocalChat

Servidor Node.js (≥ 22) que recibe las interacciones auditadas por la página de LocalChat, las guarda como un JSON por interacción y exporta datasets en JSONL. No usa base de datos externa. El contrato compartido está en [`../contract/schema.ts`](../contract/schema.ts).

## Arranque

```bash
cd server
npm install
npm run dev          # desarrollo, recarga con tsx
npm run build        # compila a dist/
npm start            # producción: node dist/server/src/index.js
npm test             # vitest, sin abrir puertos (fastify.inject)
npm run lint         # oxlint
```

Copia `.env.example` a `.env` y ajusta lo necesario, o exporta las variables en el shell. Con los valores por defecto el servidor escucha en `http://0.0.0.0:8787` y guarda en `./data`.

| Variable | Por defecto | Descripción |
|---|---|---|
| `HOST` | `0.0.0.0` | Interfaz de escucha; `0.0.0.0` permite acceso desde la LAN. |
| `PORT` | `8787` | Puerto. |
| `DATA_DIR` | `./data` | Carpeta de datos; se crea `interactions/<yyyy-mm>/` y `quarantine/`. |
| `AUTH_TOKEN` | vacío | Si se define, `/api/*` exige `Authorization: Bearer <token>`. `/health` queda abierto. |
| `CORS_ORIGINS` | `*` | Orígenes permitidos separados por comas. |
| `BODY_LIMIT_BYTES` | `2097152` | Límite del cuerpo (2 MB). |
| `LOG_LEVEL` | `info` | Nivel de log de Fastify. |

Si `HOST` no es `127.0.0.1`, no hay `AUTH_TOKEN` y `CORS_ORIGINS=*`, el servidor muestra una advertencia al arrancar: cualquier equipo de la LAN podría leer y escribir datos.

**Ejemplo para usar desde otro equipo de la LAN:**

```bash
HOST=0.0.0.0 PORT=8787 AUTH_TOKEN=mi-token CORS_ORIGINS=http://192.168.1.20:5173 npm start
```

En la página de LocalChat: pestaña **Pruebas / Entrenamiento → A. Conexiones**, poner `http://192.168.1.50:8787` y el mismo token, y pulsar **Probar conexión**. Si la página se sirve por HTTPS y el colector por HTTP, el navegador bloqueará el contenido mixto: usa HTTPS en el colector. Los datos solo salen hacia la URL que escribas; no hay telemetría de terceros.

## Almacenamiento

`DATA_DIR/interactions/<yyyy-mm>/<id>.json`, un archivo por interacción, escritura atómica (temporal + `rename`) y mutex por `interaction_id` para que un `PATCH` no se pise con un reintento del `POST`. Al arrancar se reconstruye un índice en memoria; los archivos ilegibles se mueven a `DATA_DIR/quarantine/` y se registran en el log sin detener el servidor.

## Endpoints

```bash
BASE=http://localhost:8787
TOKEN=mi-token   # omitir si AUTH_TOKEN está vacío
AUTH="Authorization: Bearer $TOKEN"
```

### GET /health

```bash
curl -s $BASE/health
# {"status":"ok","server_version":"1.0.0","schema_versions_supported":[1],"auth_required":false,"interactions_count":0,"time":"..."}
```

### POST /api/interactions

```bash
curl -s -X POST $BASE/api/interactions \
  -H "$AUTH" -H 'Content-Type: application/json' \
  --data-binary @../contract/fixtures/interaction.example.json
# 201 {"id":"...","created":true,"received_at":"..."} · 200 si ya existía (upsert)
```

Un reintento con `feedback: null` **conserva** la valoración ya almacenada.

### PATCH /api/interactions/:id/feedback

```bash
curl -s -X PATCH $BASE/api/interactions/11111111-1111-4111-8111-111111111111/feedback \
  -H "$AUTH" -H 'Content-Type: application/json' \
  --data-binary @../contract/fixtures/feedback.example.json
# 200 {"id":"...","feedback":{...,"updated_at":"..."}}
```

### GET /api/interactions (filtros y paginación)

```bash
curl -s "$BASE/api/interactions?model=qwen3:8b&outcome=satisfactory&min_rating=4&from=2026-01-01T00:00:00.000Z&sort=tokens_per_s&order=desc&limit=20&offset=0" -H "$AUTH"
# {"items":[{ "interaction_id":"...", "user_prompt_preview":"...", "tokens_per_s":16.8, "rating":5 }], "total":1, "limit":20, "offset":0}
```

Filtros disponibles: `model`, `from`, `to`, `outcome`, `min_rating`, `max_rating`, `has_feedback`, `tab_origin`, `session_id`, `conversation_id`, `q` (texto del prompt), `sort` (`created_at|tokens_per_s|wall_clock_ms`), `order` (`asc|desc`), `limit` (≤ 200), `offset`.

### GET /api/interactions/:id · DELETE /api/interactions/:id

```bash
curl -s $BASE/api/interactions/11111111-1111-4111-8111-111111111111 -H "$AUTH"
curl -s -o /dev/null -w '%{http_code}\n' -X DELETE $BASE/api/interactions/11111111-1111-4111-8111-111111111111 -H "$AUTH"  # 204
```

### GET /api/stats

```bash
curl -s "$BASE/api/stats?group_by=model" -H "$AUTH"
curl -s "$BASE/api/stats?group_by=session&session_id=22222222-2222-4222-8222-222222222222" -H "$AUTH"
```

Devuelve `overall` y `groups` con `count`, `with_feedback`, `satisfactory_rate`, `avg_tokens_per_s` y `p50`/`p95`/`avg` de `wall_clock_ms` y `ttft_ms`. Los `null` se excluyen; sin datos el resultado es `null`. `satisfactory_rate = satisfactorias / interacciones con outcome`.

### GET /api/export

```bash
curl -s "$BASE/api/export?format=sft&min_rating=4" -H "$AUTH" -o dataset-sft.jsonl
curl -s "$BASE/api/export?format=dpo&min_rating=4" -H "$AUTH" -o dataset-dpo.jsonl
curl -s "$BASE/api/export?format=raw&dry_run=true" -H "$AUTH"   # {"count":N}
```

Parámetros: `format=raw|sft|dpo` (obligatorio), `min_rating` (4 por defecto; solo `sft`/`dpo`), `model`, `from`, `to`, `include_thinking` (false por defecto), `dry_run`. La respuesta es `application/x-ndjson` (una línea JSON por registro), con `Content-Disposition` y `X-Record-Count`.

- `raw`: la Interaction completa por línea.
- `sft`: `{"messages":[system, …, user, assistant]}`. Se incluye si `outcome=satisfactory` **o** `rating >= min_rating`, sin error y con respuesta no vacía. Si existe `corrected_response`, sustituye a la respuesta del modelo. Con `include_thinking=true` el razonamiento se antepone como `<thinking>…</thinking>`.
- `dpo`: `{"prompt":[…],"chosen":[{"role":"assistant","content":"…"}],"rejected":[…],"metadata":{"chosen_id":"…","rejected_id":"…"}}`. Se genera por respuesta corregida (preferencia explícita, aunque no haya rating) o por dos respuestas enlazadas por `parent_interaction_id` con diferencia de rating ≥ 1.

## Errores

Formato uniforme: `{"error":{"code":"validation_error","message":"...","details":[{"path":"metrics.eval_count","message":"Expected number"}]}}`. Códigos: `unauthorized` (401), `not_found`/`interaction_not_found` (404), `payload_too_large` (413), `validation_error`/`unsupported_schema_version` (422), `internal_error` (500). El parámetro `:id` debe ser UUID (si no, 422, evitando path traversal).

## Dependencias

- `fastify` y `@fastify/cors`: servidor HTTP mínimo y preflight CORS.
- `zod`: valida el mismo esquema que usa la página (fuente única de verdad).
- `tsx`, `vitest`, `typescript`, `@types/node` y `oxlint` (desarrollo): recarga, pruebas con `inject`, compilación y tipos/lint.
