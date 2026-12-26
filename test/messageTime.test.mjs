import assert from "node:assert/strict";
import test from "node:test";
import { formatMessageTime, msUntilNextDay, validSentAt } from "../src/lib/messageTime.ts";
import { conversationSignature, storedFields, toStoredMessages } from "../src/lib/conversation.ts";

// Fechas construidas en hora local: el resultado no depende de la zona horaria donde corran las pruebas.
const local = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const iso = (...args) => local(...args).toISOString();
const NOW = local(2026, 12, 26, 15, 0);

test("hoy, ayer, mismo año y otro año", () => {
  assert.equal(formatMessageTime(iso(2026, 12, 26, 13, 5), NOW), "Hoy, 1:05 p. m.");
  assert.equal(formatMessageTime(iso(2026, 12, 25, 18, 40), NOW), "Ayer, 6:40 p. m.");
  assert.equal(formatMessageTime(iso(2026, 12, 22, 9, 15), NOW), "22 dic, 9:15 a. m.");
  assert.equal(formatMessageTime(iso(2025, 12, 22, 9, 15), NOW), "22 dic 2025, 9:15 a. m.");
  assert.equal(formatMessageTime(iso(2026, 9, 1, 9, 15), NOW), "1 sep, 9:15 a. m.");
});

test("las 12 de la noche son a. m. y las 12 del día p. m.", () => {
  assert.equal(formatMessageTime(iso(2026, 12, 26, 0, 0), NOW), "Hoy, 12:00 a. m.");
  assert.equal(formatMessageTime(iso(2026, 12, 26, 12, 0), NOW), "Hoy, 12:00 p. m.");
});

test("Hoy y Ayer van por día de calendario, no por 24 horas", () => {
  const sent = iso(2026, 12, 25, 23, 59);
  assert.equal(formatMessageTime(sent, local(2026, 12, 25, 23, 59)), "Hoy, 11:59 p. m.");
  assert.equal(formatMessageTime(sent, local(2026, 12, 26, 0, 1)), "Ayer, 11:59 p. m.");
  assert.equal(formatMessageTime(iso(2026, 12, 25, 0, 1), local(2026, 12, 26, 23, 59)), "Ayer, 12:01 a. m.");
  assert.equal(formatMessageTime(sent, local(2026, 12, 27, 0, 1)), "25 dic, 11:59 p. m.");
  assert.equal(formatMessageTime(iso(2026, 12, 31, 22, 0), local(2027, 1, 1, 1, 0)), "Ayer, 10:00 p. m.");
});

test("una fecha ausente o inválida no muestra nada", () => {
  for (const value of [undefined, null, "", "ayer", "2026-12-26", "2026-12-26T10:00:00Z", "2026-02-30T10:00:00.000Z", "2026-12-26T10:00:00.000-05:00", 1700000000000]) {
    assert.equal(validSentAt(value), undefined, String(value));
    assert.equal(formatMessageTime(value, NOW), "", String(value));
  }
});

test("el tiempo hasta la medianoche local", () => {
  assert.equal(msUntilNextDay(local(2026, 12, 26, 23, 59)), 60_000);
});

test("sentAt va y vuelve del guardado; sin fecha o inválido se omite la clave", () => {
  const sentAt = "2026-12-26T18:05:00.000Z";
  const stored = toStoredMessages([
    { id: 1, role: "user", text: "con fecha", sentAt },
    { id: 2, role: "ai", text: "vieja" },
    { id: 3, role: "ai", text: "nula", sentAt: null },
    { id: 4, role: "ai", text: "mala", sentAt: "" },
    { id: 5, role: "ai", text: "error", sentAt, transient: true },
  ]);
  assert.deepEqual(stored, [
    { role: "user", text: "con fecha", sentAt },
    { role: "ai", text: "vieja" },
    { role: "ai", text: "nula" },
    { role: "ai", text: "mala" },
  ]);
  const restored = JSON.parse(JSON.stringify(stored)).map((m, id) => ({ id, ...storedFields(m) }));
  assert.deepEqual(toStoredMessages(restored), stored);
});

test("restaurar no cambia la firma, aunque las claves lleguen en otro orden", () => {
  const sentAt = "2026-12-26T18:05:00.000Z";
  const fromServer = [{ sentAt, text: "hola", role: "user" }, { text: "qué tal", reportId: "r1", role: "ai", sentAt: null }];
  const history = [{ text: "hola", role: "user" }];
  const restored = fromServer.map((m, id) => ({ id, ...storedFields(m) }));

  assert.equal(
    conversationSignature("c1", toStoredMessages(restored), [{ role: "user", text: "hola" }]),
    conversationSignature("c1", fromServer, history),
  );
  assert.notEqual(conversationSignature("c1", [{ role: "user", text: "hola" }], history), conversationSignature("c1", [{ role: "user", text: "hola", sentAt }], history));
});
