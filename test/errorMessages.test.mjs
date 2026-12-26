import assert from "node:assert/strict";
import test from "node:test";
import { httpErrorMessage, NETWORK_ERROR_MESSAGE } from "../src/lib/errorMessages.ts";

test("sin texto del servidor: mensaje claro, sin códigos", () => {
  for (const status of [400, 401, 403, 404, 408, 429, 500, 502, 503, 504]) {
    const message = httpErrorMessage(status);
    assert.doesNotMatch(message, /HTTP|API|\d{3}/, String(status));
    assert.match(message, /(inténtalo|vuelve)/i, String(status));
  }
});

test("el texto propio del servidor se conserva; el genérico de autenticación no", () => {
  assert.equal(httpErrorMessage(500, "el widget tiene una configuración inválida"), "el widget tiene una configuración inválida");
  assert.equal(httpErrorMessage(403, "tenant bloqueado"), "tenant bloqueado");
  assert.equal(httpErrorMessage(403, "no autenticado"), httpErrorMessage(403));
  assert.equal(httpErrorMessage(401, "Unauthorized"), httpErrorMessage(401));
  assert.equal(httpErrorMessage(500, ""), httpErrorMessage(500));
});

test("el 429 por defecto no se confunde con el cupo diario del asistente", () => {
  assert.doesNotMatch(httpErrorMessage(429), /hoy|mañana/);
});

test("la API conserva el status y traduce la falta de conexión", async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  // La URL se lee al cargar el módulo: se define antes de importarlo.
  globalThis.__viteEnv = { VITE_API_BASE_URL: "http://api.test" };
  const { api: configured, ApiError } = await import("../src/api/client.ts");
  delete globalThis.__viteEnv;

  globalThis.fetch = async () => new Response("<html>", { status: 502 });
  await assert.rejects(configured.me("t"), (error) => error instanceof ApiError && error.status === 502 && error.message === httpErrorMessage(502));
  globalThis.fetch = async () => new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 });
  await assert.rejects(configured.me("t"), (error) => error.status === 401 && error.message === httpErrorMessage(401));
  globalThis.fetch = async () => { throw new TypeError("Failed to fetch"); };
  await assert.rejects(configured.me("t"), (error) => error instanceof TypeError && error.message === NETWORK_ERROR_MESSAGE);
  globalThis.fetch = async () => { throw new DOMException("cancelado", "AbortError"); };
  await assert.rejects(configured.me("t"), { name: "AbortError" });
});
