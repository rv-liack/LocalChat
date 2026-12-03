# LocalChat · laboratorio de auditoría y datasets

LocalChat es un chat web para modelos locales de Ollama. Esta versión convierte cada interacción en un registro auditable: captura métricas, permite valorar la respuesta y envía todo a un colector local configurable para preparar datasets de fine-tuning. **El fine-tuning no se hace aquí**: esta aplicación solo captura, almacena y exporta; el entrenamiento se hará después en el servidor con otras herramientas.

## Arquitectura

```
contract/   Esquema Zod compartido (única fuente de verdad) + fixtures
src/        Cliente Vite + React (pestañas Chat y Pruebas / Entrenamiento)
server/     Colector Fastify + TypeScript (ver server/README.md)
```

- **Cliente**: React 19 + Vite 8 + TypeScript estricto. Estado con Context API; ajustes, historial y cola en `localStorage`. Sin librerías de UI ni gráficos (SVG a mano).
- **Servidor**: Node.js ≥ 22, Fastify, `@fastify/cors`, Zod. Un JSON por interacción en `DATA_DIR/interactions/<yyyy-mm>/<id>.json`, sin base de datos externa.
- **Dependencias añadidas**: `zod` (contrato compartido cliente/servidor) y `vitest`/`tsx` (pruebas y desarrollo). En el servidor, `fastify` y `@fastify/cors`. No hay telemetría de terceros: los datos solo salen hacia la URL que configures.

## Instalación y arranque

```bash
# 1) Cliente
npm install
npm run dev          # http://localhost:5173
npm run build        # tsc -b && vite build
npm run lint         # oxlint
npm test             # vitest: contrato y métricas

# 2) Colector (en otra terminal)
cd server
npm install
npm run dev          # http://localhost:8787
# o: npm run build && npm start
npm test             # 14 pruebas con fastify.inject, sin abrir puertos
```

Copia `server/.env.example` a `.env` para ajustar `HOST`, `PORT`, `DATA_DIR`, `AUTH_TOKEN`, `CORS_ORIGINS`, `BODY_LIMIT_BYTES` y `LOG_LEVEL`. El detalle de endpoints y ejemplos `curl` está en [`server/README.md`](server/README.md).

### Ollama y CORS

El cliente llama a `GET /api/tags`, `POST /api/show`, `GET /api/version` y `POST /api/chat` (con `stream: true`) en la URL base configurada (por defecto `http://localhost:11434`). Arranca Ollama con:

```bash
OLLAMA_HOST=0.0.0.0
OLLAMA_ORIGINS=*
# o, más restrictivo: OLLAMA_ORIGINS=http://localhost:5173
```

Si falta `OLLAMA_ORIGINS`, el navegador bloquea la petición por CORS; la interfaz muestra esa pista al probar la conexión. Si la página se sirve por HTTPS y el colector por HTTP, avisa de contenido mixto.

Para apuntar la interfaz al colector: pestaña **Pruebas / Entrenamiento → A. Conexiones**, escribe p. ej. `http://192.168.1.50:8787`, el token (si `AUTH_TOKEN` está definido) y pulsa **Probar conexión**. El indicador muestra *Conectado*, *Sin conexión* o el número de *pendientes en cola*.

## Uso

1. **Chat**: funciona como siempre. Las conversaciones se conservan al cambiar de pestaña. La barra de pestañas queda fija arriba aunque se desplace el contenido; la pestaña activa se guarda en `localStorage` y en la URL (`#chat` / `#lab`), así que sobrevive a recargas. Atajos: **Ctrl/⌘+1** para Chat y **Ctrl/⌘+2** para Pruebas / Entrenamiento. Las flechas izquierda/derecha, Inicio y Fin navegan entre pestañas cuando una tiene el foco.
2. **Pruebas / Entrenamiento**:
   - **A. Conexiones**: URL de Ollama, colector, token, modelo, notas de hardware e interruptor «Registrar interacciones».
   - **B. Parámetros**: `think`, `num_ctx`, `temperature`, `top_p`, `top_k`, `min_p`, `repeat_penalty`, `seed`, `num_predict`, `stop`, `keep_alive` y prompt de sistema. Botón **Restablecer**. Se aplican a las peticiones de *las dos pestañas* y se persisten en `localStorage`.
   - Envío de prompts, métricas en vivo, historial, resumen agregado y exportaciones.
3. Bajo cada respuesta hay **Regenerar con estos parámetros** y un formulario de **Valorar respuesta** (se puede editar después). La interacción se envía al terminar la respuesta, sin esperar la valoración; la valoración viaja después con `PATCH` y la cola garantiza que el `POST` va primero.

## Esquema JSON de cada interacción (`schema_version: 1`)

Definido en [`contract/schema.ts`](contract/schema.ts); ejemplo válido en [`contract/fixtures/interaction.example.json`](contract/fixtures/interaction.example.json). Ambos extremos validan con el mismo esquema (hay pruebas obligatorias que lo comprueban).

```json
{
  "schema_version": 1,
  "interaction_id": "uuid",
  "session_id": "uuid",
  "conversation_id": "uuid",
  "turn_index": 0,
  "parent_interaction_id": null,
  "created_at": "ISO-8601",
  "tab_origin": "chat | lab",
  "model": { "name": "", "digest": "", "family": "", "parameter_size": "", "quantization": "", "ollama_version": "", "capabilities": [] },
  "hardware_notes": "",
  "request": { "system_prompt": "", "messages_sent": [], "user_prompt": "", "think": null, "keep_alive": null, "options": {} },
  "response": { "content": "", "thinking": null, "done_reason": "", "error": null },
  "metrics": {
    "total_duration_ms": 0, "load_duration_ms": 0,
    "prompt_eval_count": 0, "prompt_eval_duration_ms": 0, "prompt_tokens_per_s": null,
    "eval_count": 0, "eval_duration_ms": 0, "tokens_per_s": null,
    "ttft_ms": 0, "wall_clock_ms": 0, "chunks": 0,
    "prompt_chars": 0, "response_chars": 0,
    "thinking_chars": null, "thinking_ms": null, "thinking_tokens_estimated": null
  },
  "feedback": null
}
```

Notas del contrato:

- `request.messages_sent` es la conversación completa enviada (system + turnos previos + usuario actual); `user_prompt` es solo el último mensaje del usuario.
- `turn_index` cuenta los mensajes de usuario de la conversación; `parent_interaction_id` enlaza una regeneración con la respuesta original.
- Los campos no aplicables son `null`, nunca se omiten ni se inventan. El prompt de sistema va como mensaje `system` y también en `request.system_prompt`; `think` y `keep_alive` van como campos de primer nivel en `POST /api/chat`; el resto de parámetros van en `options`.
- Las duraciones de Ollama llegan en nanosegundos y se guardan en ms (`ns / 1e6`, sin redondear). `tokens/s = eval_count / (eval_duration / 1e9)` y análogo para el prompt. Si faltan conteos o hay división por cero, la tasa es `null` (p. ej. caché de prompt).
- `ttft_ms`, `wall_clock_ms` y `chunks` se miden en el cliente. `message.thinking` se guarda aparte en `response.thinking` con su longitud y duración; `thinking_tokens_estimated` es una estimación (≈ caracteres / 4) porque Ollama no reporta tokens de razonamiento por separado.
- Un error o cancelación **también** genera registro: `response.error` y métricas parciales.
- `feedback` es `null` al crear; el servidor añade `updated_at` al guardar una valoración (el cliente no lo envía). Enums en inglés (estables), textos en español en la UI.

## Envío robusto y exportación

Tras cada respuesta se hace `POST /api/interactions`. Si falla, la petición entra en una cola persistente en `localStorage` con reintentos exponenciales (1 s → 2 s → … → 60 s) y botón **Reintentar ahora**. La cola es FIFO: un `PATCH` nunca supera al `POST` de su interacción. Si un `PATCH` recibe 404 y su `POST` ya no está pendiente, se descarta y se avisa. El `POST` es idempotente (upsert por `interaction_id`) y un reintento con `feedback: null` **no borra** la valoración existente.

Exportaciones del servidor (`GET /api/export`, JSONL):

- `raw`: una Interaction completa por línea.
- `sft`: `{"messages":[…, {"role":"assistant","content":"…"}]}`; incluye respuestas satisfactorias o con `rating >= min_rating` (4 por defecto), sin error; usa la respuesta corregida si existe.
- `dpo`: `{"prompt":[…],"chosen":[…],"rejected":[…],"metadata":{"chosen_id":"…","rejected_id":"…"}}`; se genera por respuesta corregida o por dos respuestas enlazadas por `parent_interaction_id` con diferencia de rating ≥ 1.

La pestaña también permite descargar el historial local en JSON y consultar `sft`, `dpo` y `raw` del servidor con filtros de modelo y valoración mínima.

## Límites conocidos y discrepancias observadas

- El contrato versionado guarda las duraciones en **ms**, no los nanosegundos crudos como campos adicionales: añadirlos rompería el esquema definido en la especificación. La conversión no redondea, así que es reversible salvo por precisión de coma flotante.
- `think`: el soporte se detecta con `capabilities` de `POST /api/show`. Si el modelo no expone `think`/`thinking` o la llamada falla, el control se deshabilita (o se marca como desconocido) y se explica en la UI; nunca se inventa soporte. Si Ollama ignora o rechaza un parámetro, la respuesta normal continúa y el error queda registrado en `response.error`.
- `GET /api/version` puede no estar disponible en versiones antiguas de Ollama: en ese caso `ollama_version` queda como cadena vacía.
- `prompt_eval_count` puede estar ausente con caché de prompt: las tasas relacionadas se guardan como `null`.
- `num_predict` por defecto es `-1` (ilimitado en Ollama) y `seed: 0` (no fijo). `min_p: 0` y `top_k: 40` son valores neutros habituales.
- La valoración no se envía automáticamente al cambiar de valor en el formulario: hay que pulsar **Enviar valoración**; se puede reenviar para editar.
- El historial local se limita a las 300 interacciones más recientes por navegador para no agotar `localStorage`; el colector conserva todas. La pestaña activa no se restaura tras recargar (la lista de conversaciones sí).
- Las exportaciones `sft`/`dpo` se generan en el servidor; el cliente solo descarga el resultado. No se incluye razonamiento salvo `include_thinking=true` (en `sft`, como prefijo `<thinking>…</thinking>`).
- Las pruebas usan un servidor Ollama simulado en memoria cuando no hay Ollama disponible; no se han detectado discrepancias adicionales en la API de Ollama más allá de las documentadas arriba.

## Prueba rápida de punta a punta

1. Arranca Ollama con `OLLAMA_ORIGINS=*`, el cliente (`npm run dev`) y el colector (`cd server && npm run dev`).
2. En **Pruebas / Entrenamiento**, configura la URL del colector y prueba la conexión; selecciona modelo y envía un mensaje desde **Lab** o desde **Chat**.
3. Comprueba el archivo en `server/data/interactions/<yyyy-mm>/<id>.json` y `GET /health`.
4. Valora la respuesta; verifica el campo `feedback` en el archivo y en `GET /api/stats`.
5. Descarga `sft`/`dpo` desde **E. Exportación** o con `curl` (ejemplos en `server/README.md`).
