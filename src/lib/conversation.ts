import type { ApiAssistantHistoryTurn, ApiConversationSummary, ApiReport, ApiStoredMessage } from "../api/client";
import { validSentAt } from "./messageTime";

// Deben coincidir con MAX_MESSAGES / MAX_TEXT_LENGTH en ticket-parsing-cloud/src/conversations/conversationStore.ts.
export const MAX_STORED_MESSAGES = 100;
export const MAX_STORED_TEXT = 20_000;

export interface ChatMessage {
  id: number;
  role: "ai" | "user";
  text: string;
  /** Contenido del reporte para los botones de PDF/CSV; al restaurar se vuelve a pedir con `reportId`. */
  report?: ApiReport;
  reportId?: string;
  /** Cuándo se envió la pregunta o llegó la respuesta; falta en el saludo y en mensajes viejos. */
  sentAt?: string;
  /** Saludo inicial y errores de conexión: se muestran, pero no forman parte de la conversación guardada. */
  transient?: boolean;
}

/** ISO de creación + sufijo, el mismo formato que el reportId: la conversación más nueva ordena última. */
export function newConversationId(now: Date = new Date(), random: Pick<Crypto, "getRandomValues"> = crypto): string {
  const bytes = random.getRandomValues(new Uint8Array(4));
  return `${now.toISOString()}_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

// Debe coincidir con MAX_TITLE_LENGTH / deriveTitle en ticket-parsing-cloud/src/conversations/conversationStore.ts.
export const MAX_TITLE_LENGTH = 60;

/** Título del historial: el primer mensaje del usuario, con espacios colapsados y cortado. */
export function deriveTitle(messages: ApiStoredMessage[]): string {
  const text = (messages.find((m) => m.role === "user")?.text ?? "").replace(/\s+/g, " ").trim();
  return text.length > MAX_TITLE_LENGTH ? `${text.slice(0, MAX_TITLE_LENGTH).trimEnd()}…` : text || "Conversación";
}

/** La parte ISO del id es la fecha de creación (el backend la guarda igual en `createdAt`). */
export function conversationCreatedAt(conversationId: string): string {
  return conversationId.split("_")[0];
}

export interface ConversationGroup { label: string; items: ApiConversationSummary[] }

/** Agrupa el historial por día de creación (hora local) en Hoy / Ayer / Últimos 7 días / Más antiguas, conservando el orden. */
export function groupConversations(items: ApiConversationSummary[], now: Date = new Date()): ConversationGroup[] {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(now);
  const groups: ConversationGroup[] = [];
  for (const item of items) {
    const created = new Date(item.createdAt);
    const days = Number.isNaN(created.getTime()) ? Infinity : Math.round((today - startOfDay(created)) / 86_400_000);
    const label = days <= 0 ? "Hoy" : days === 1 ? "Ayer" : days <= 7 ? "Últimos 7 días" : "Más antiguas";
    const last = groups.at(-1);
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Filtra el historial cargado por título, sin distinguir mayúsculas ni tildes. */
export function filterConversations(items: ApiConversationSummary[], query: string): ApiConversationSummary[] {
  const needle = normalize(query.trim());
  return needle ? items.filter((item) => normalize(item.title).includes(needle)) : items;
}

/** Hora corta para la fila del historial: hora si es de hoy, "Ayer", día de la semana (últimos 7 días) o "12 jun". */
export function formatConversationTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return date.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (days === 1) return "Ayer";
  if (days < 7) return date.toLocaleDateString("es", { weekday: "short" }).replace(".", "");
  return date.toLocaleDateString("es", { day: "numeric", month: "short" }).replace(".", "");
}

// La conversación abierta sobrevive a un refresh de la pestaña, pero una pestaña nueva arranca en blanco
// (el resto se abre desde el historial). Solo se guarda el id: el contenido siempre sale del backend.
const ACTIVE_KEY = "innoapp.ai.activeConversation";

export function readActiveConversation(storage: Pick<Storage, "getItem"> | undefined = safeSessionStorage()): string | null {
  try {
    return storage?.getItem(ACTIVE_KEY) || null;
  } catch {
    return null;
  }
}

export function writeActiveConversation(conversationId: string | null, storage: Pick<Storage, "setItem" | "removeItem"> | undefined = safeSessionStorage()) {
  try {
    if (conversationId) storage?.setItem(ACTIVE_KEY, conversationId);
    else storage?.removeItem(ACTIVE_KEY);
  } catch {
    // Sin storage (modo privado, cuota): tras un refresh se vuelve a la vista en blanco.
  }
}

function safeSessionStorage(): Storage | undefined {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}

export function toStoredMessages(messages: ChatMessage[]): ApiStoredMessage[] {
  return messages
    .filter((m) => !m.transient && m.text.trim())
    .slice(-MAX_STORED_MESSAGES)
    .map((m) => storedFields({ ...m, text: m.text.slice(0, MAX_STORED_TEXT) }));
}

/** Solo los campos que se guardan, sin claves vacías: la usan el guardado y la restauración. */
export function storedFields({ role, text, reportId, sentAt }: ApiStoredMessage): ApiStoredMessage {
  const date = validSentAt(sentAt);
  return { role, text, ...(reportId ? { reportId } : {}), ...(date ? { sentAt: date } : {}) };
}

/** Para no volver a guardar lo que acaba de restaurarse ni lo que ya se guardó. */
export function conversationSignature(conversationId: string, messages: ApiStoredMessage[], history: ApiAssistantHistoryTurn[]): string {
  // Se normalizan los campos: el orden de las claves que devuelve el backend no debe contar como cambio.
  return JSON.stringify([conversationId, messages.map(storedFields), history.map(({ role, text }) => ({ role, text }))]);
}
