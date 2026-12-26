// Fecha y hora de cada mensaje del chat, en la zona horaria del dispositivo.
// Se arma a mano (sin Intl) para que la salida no cambie entre navegadores: según la versión,
// Intl mete espacios especiales, puntos o nombres de mes distintos.

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// Debe coincidir con isIsoTimestamp en ticket-parsing-cloud/src/conversations/conversationStore.ts.
const SENT_AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** Devuelve el `sentAt` solo si tiene el formato exacto de `toISOString()`; si no, se trata como ausente. */
export function validSentAt(value: unknown): string | undefined {
  if (typeof value !== "string" || !SENT_AT_PATTERN.test(value)) return undefined;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value ? value : undefined;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Hoy, 1:05 p. m.", "Ayer, 6:40 p. m.", "22 dic, 9:15 a. m." o "22 dic 2025, 9:15 a. m."; "" si no hay fecha válida. */
export function formatMessageTime(iso: unknown, now: Date = new Date()): string {
  const valid = validSentAt(iso);
  if (!valid) return "";
  const date = new Date(valid);
  const hours = date.getHours();
  const time = `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${hours < 12 ? "a. m." : "p. m."}`;
  if (sameDay(date, now)) return `Hoy, ${time}`;
  if (sameDay(date, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return `Ayer, ${time}`;
  const year = date.getFullYear() === now.getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${year}, ${time}`;
}

/** Milisegundos que faltan para la próxima medianoche local. */
export function msUntilNextDay(now: Date = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}
