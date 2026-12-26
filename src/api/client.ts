import { browserTimeZone } from "../lib/businessTimeZone";
import { httpErrorMessage, NETWORK_ERROR_MESSAGE, UNREADABLE_RESPONSE_MESSAGE } from "../lib/errorMessages";

const API_URL = (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "");

export interface ApiTicket {
  ticketId: string;
  port: string;
  capturedAt: string;
  status: "pending" | "parsed" | "needs_review" | "failed" | "discarded";
  items?: Array<{ description?: string; quantity?: number; unitPrice?: number; subtotal?: number; voided?: boolean }>;
  total?: number;
  tax?: number;
  discount?: number;
  tip?: number;
  paymentDueDate?: string;
  paymentMethod?: string;
  failReason?: string;
  parsedBy?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewDecision?: "confirmed" | "discarded";
}

export interface ApiAgent {
  agentId: string;
  name: string;
  createdAt: string;
  lastSeenAt?: string;
  version?: string;
  location?: { label?: string; city?: string; lat?: number; lng?: number };
}

export interface AgentLocation {
  label: string;
  city: string;
  lat: number;
  lng: number;
}

export interface ApiActivationCode { code: string; status: "unused" | "used"; createdAt: string; usedAt?: string; agentId?: string }
export interface ApiTicketImage { ticketId: string; width: number; height: number; png: string }
export interface ApiWidget {
  widgetId: string;
  name: string;
  visualization: "kpi" | "bar" | "line" | "donut" | "table";
  metric: { field: string; aggregation: "sum" | "avg" | "max" | "min" | "count" | "daily_avg" };
  /** Solo KPI: segunda cifra que se muestra junto a la principal. */
  secondaryMetric?: { field: string; aggregation: "sum" | "avg" | "max" | "min" | "count" | "daily_avg" };
  groupBy?: string;
  filters?: { dateFrom?: string; dateTo?: string; port?: string; agentId?: string; status?: ApiTicket["status"]; descriptionContains?: string; paymentMethod?: string };
  createdAt: string;
}
export type ApiWidgetData = Array<{ label?: string; value: number | null; sampleCount?: number }>;
export interface ApiReportSection {
  kind: "kpi" | "trend" | "ranking";
  heading: string;
  field: string;
  aggregation: string;
  groupBy?: string;
  data: ApiWidgetData;
  /** Solo KPIs con rango de fechas: valor del periodo anterior de igual duración. */
  previous?: number | null;
}
export interface ApiReport { title: string; generatedAt: string; sections: ApiReportSection[] }
/** Widget que el asistente validó en el servidor y que el cliente crea por `POST /widgets`. */
export type ApiWidgetDraft = Omit<ApiWidget, "widgetId" | "createdAt">;
export interface ApiAssistantAnswer { answer: string; report?: ApiReport; reportId?: string; widget?: ApiWidgetDraft }
export interface ApiReportListItem { reportId: string; title: string; createdAt: string; expiresAt: string }
export interface ApiStoredReport { reportId: string; summary: string; report: ApiReport; createdAt: string; expiresAt: string }
export interface ApiAssistantHistoryTurn { role: "user" | "assistant"; text: string }
export interface ApiStoredMessage {
  role: "user" | "ai";
  text: string;
  reportId?: string;
  /** ISO UTC con milisegundos. Falta en los mensajes viejos; el backend rechaza null o vacío. */
  sentAt?: string;
}
export interface ApiConversationSummary { conversationId: string; title: string; createdAt: string; updatedAt: string; expiresAt: string }
export interface ApiConversation extends ApiConversationSummary { messages: ApiStoredMessage[]; history: ApiAssistantHistoryTurn[] }
export interface ApiOnboardingState {
  version: 1;
  startedAt?: string;
  lastDeferredAt?: string;
  completedAt?: string;
  productTourCompletedAt?: string;
  starterDashboardCreatedAt?: string;
}
/** Ficha liviana del negocio (P1): moneda, locale, rubro y horarios. */
export type ApiOpeningHoursDay = { open: string; close: string } | "closed";
export interface ApiBusinessProfile {
  currency?: string;
  locale?: string;
  industry?: string;
  openingHours?: {
    default?: { open: string; close: string };
    byWeekday?: Partial<Record<"1" | "2" | "3" | "4" | "5" | "6" | "7", ApiOpeningHoursDay>>;
  };
}
export interface ApiMe {
  tenantId: string;
  businessName: string;
  createdAt: string;
  /** null identifica una cuenta anterior al onboarding. */
  onboarding: ApiOnboardingState | null;
  /** Ficha de negocio; null si todavía no se cargó. Ausente en backends anteriores a P1. */
  profile?: ApiBusinessProfile | null;
  /** Interruptores de funciones en beta de este negocio. Ausente (backend anterior) = todo apagado. */
  features?: { advisorView?: boolean };
  /** Prompts sugeridos propios de esta persona; null/ausente = los predeterminados del cliente. */
  suggestedPrompts?: Array<{ q: string; label: string }> | null;
  /**
   * Zona IANA del negocio (`advisor.timeZone`). null/ausente = sin zona: el
   * dashboard cae al navegador, igual que Ask / dataHandler.
   */
  timeZone?: string | null;
}
export type OnboardingAction = "start" | "defer" | "complete" | "complete-product-tour" | "create-starter-dashboard";
export type ApiBusinessProfilePatch = {
  currency?: string | null;
  locale?: string | null;
  industry?: string | null;
  openingHours?: ApiBusinessProfile["openingHours"] | null;
};

export type ApiMatterSeverity = "info" | "warn" | "critical";
export type ApiMatterStatus = "new" | "seen" | "dismissed" | "resolved";
/** Un aviso del asesor del negocio (Innova). `title`, `detail` y `spoken` ya vienen redactados por el backend. */
export interface ApiMatter {
  id: string;
  detector: string;
  scope: string;
  branchLabel: string | null;
  title: string;
  detail: string;
  spoken: string;
  periodDate: string;
  severity: ApiMatterSeverity;
  status: ApiMatterStatus;
  expected: number | null;
  actual: number | null;
  evidence: Record<string, string | number | null>;
  createdAt: string;
  updatedAt: string;
  seenAt: string | null;
  resolvedAt: string | null;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const isAbort = (error: unknown) => (error as { name?: string } | null)?.name === "AbortError";

async function readErrorBody(response: Response): Promise<never> {
  const body = (await response.json().catch((error: unknown) => {
    if (isAbort(error)) throw error;
    return null;
  })) as { error?: unknown } | null;
  throw new ApiError(httpErrorMessage(response.status, body?.error), response.status);
}

/** Cuerpo de una respuesta correcta. Si llega cortado o no es JSON, el error del motor no le sirve a la persona. */
async function readBody<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch (error) {
    if (isAbort(error)) throw error;
    // Conexión cortada a mitad del cuerpo: mismo tratamiento que no haber podido conectarse.
    if (error instanceof TypeError) throw new TypeError(NETWORK_ERROR_MESSAGE, { cause: error });
    throw new ApiError(UNREADABLE_RESPONSE_MESSAGE, response.status);
  }
}

/** `fetch` sin respuesta (sin conexión, DNS, CORS) lanza un TypeError con el texto crudo del navegador. */
async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    // Sigue siendo TypeError (el asistente lo distingue); las cancelaciones pasan tal cual.
    if (error instanceof TypeError) throw new TypeError(NETWORK_ERROR_MESSAGE, { cause: error });
    throw error;
  }
}

async function request<T>(idToken: string, path: string, init?: RequestInit): Promise<T> {
  if (!API_URL) throw new Error("Falta VITE_API_BASE_URL en la configuración del frontend");
  const response = await send(`${API_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) return readErrorBody(response);
  return response.status === 204 ? (undefined as T) : readBody<T>(response);
}

/** Sin token — a diferencia de `request()`, esto es para el único endpoint público: `POST /signup` (la persona todavía no tiene ninguna credencial). */
async function requestPublic<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_URL) throw new Error("Falta VITE_API_BASE_URL en la configuración del frontend");
  const response = await send(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) return readErrorBody(response);
  return readBody<T>(response);
}

export const api = {
  signup: (businessName: string, email: string, password: string) =>
    requestPublic<{ tenantId: string }>("/signup", { method: "POST", body: JSON.stringify({ businessName, email, password }) }),
  me: (token: string, signal?: AbortSignal) => request<ApiMe>(token, "/me", { signal }),
  updateOnboarding: (token: string, action: OnboardingAction, signal?: AbortSignal) =>
    request<{ onboarding: ApiOnboardingState }>(token, "/me/onboarding", { method: "PATCH", body: JSON.stringify({ action }), signal }),
  /** Actualiza la ficha del negocio (moneda, horarios, rubro). Campos en null se borran. */
  updateProfile: (token: string, patch: ApiBusinessProfilePatch, signal?: AbortSignal) =>
    request<{ profile: ApiBusinessProfile | null }>(token, "/me/profile", { method: "PATCH", body: JSON.stringify(patch), signal }),
  /** Una página de tickets; `nextCursor` viene solo si hay más. Con `status` consulta el índice por estado. */
  tickets: (token: string, opts: { status?: ApiTicket["status"]; cursor?: string } = {}, signal?: AbortSignal) => {
    const query = new URLSearchParams({ limit: "100" });
    if (opts.status) query.set("status", opts.status);
    if (opts.cursor) query.set("cursor", opts.cursor);
    return request<{ tickets: ApiTicket[]; nextCursor?: string }>(token, `/tickets?${query}`, { signal });
  },
  /**
   * Confirmar o descartar un ticket `needs_review` — la única forma en que
   * sale de ese estado. `capturedAt` se manda porque ya lo tiene el
   * dashboard (viene con cada ticket) y el backend lo necesita para ubicar
   * el registro en DynamoDB.
   */
  reviewTicket: (token: string, ticketId: string, capturedAt: string, action: "confirm" | "discard", signal?: AbortSignal) =>
    request<{ ticketId: string; status: ApiTicket["status"] }>(token, `/tickets/${encodeURIComponent(ticketId)}`, {
      method: "PATCH",
      body: JSON.stringify({ action, capturedAt }),
      signal,
    }),
  /**
   * Reconstruye la imagen del ticket-imagen (Loggro y similares imprimen la
   * factura entera como bitmap) para comparar contra lo que extrajo Bedrock
   * antes de confirmar/descartar. 404 si el ticket se capturó como texto —
   * no hay nada que reconstruir en ese caso.
   */
  ticketImage: (token: string, ticketId: string, capturedAt: string, signal?: AbortSignal) =>
    request<ApiTicketImage>(token, `/tickets/${encodeURIComponent(ticketId)}/image?capturedAt=${encodeURIComponent(capturedAt)}`, { signal }),
  agents: (token: string, signal?: AbortSignal) => request<{ agents: ApiAgent[] }>(token, "/agents", { signal }),
  updateAgentLocation: (token: string, id: string, location: AgentLocation, signal?: AbortSignal) =>
    request<{ agentId: string; location: AgentLocation }>(token, `/agents/${encodeURIComponent(id)}/location`, {
      method: "PATCH",
      body: JSON.stringify(location),
      signal,
    }),
  activationCodes: (token: string, signal?: AbortSignal) => request<{ codes: ApiActivationCode[] }>(token, "/activation-codes", { signal }),
  widgets: (token: string, signal?: AbortSignal) => request<{ widgets: ApiWidget[] }>(token, "/widgets", { signal }),
  /** `range` filtra por fechas inclusivas; sin él se aplica la ventana predeterminada del servidor. */
  widgetData: (token: string, id: string, range?: { dateFrom: string; dateTo: string }, signal?: AbortSignal) =>
    request<{ data: ApiWidgetData; secondaryData?: ApiWidgetData }>(
      token,
      `/widgets/${encodeURIComponent(id)}/data?${range ? `dateFrom=${range.dateFrom}&dateTo=${range.dateTo}&` : ""}tz=${encodeURIComponent(browserTimeZone())}`,
      { signal },
    ),
  createWidget: (token: string, body: Omit<ApiWidget, "widgetId" | "createdAt">, signal?: AbortSignal) =>
    request<ApiWidget>(token, "/widgets", { method: "POST", body: JSON.stringify(body), signal }),
  deleteWidget: (token: string, id: string, signal?: AbortSignal) => request<void>(token, `/widgets/${encodeURIComponent(id)}`, { method: "DELETE", signal }),
  reports: (token: string, cursor?: string, signal?: AbortSignal) =>
    request<{ reports: ApiReportListItem[]; nextCursor?: string }>(token, `/reports${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { signal }),
  report: (token: string, reportId: string, signal?: AbortSignal) => request<ApiStoredReport>(token, `/reports/${encodeURIComponent(reportId)}`, { signal }),
  deleteReport: (token: string, reportId: string, signal?: AbortSignal) => request<void>(token, `/reports/${encodeURIComponent(reportId)}`, { method: "DELETE", signal }),
  /** `matterId` (opcional): aviso de Innova al tocar Preguntar — el backend llama explain_matter. */
  assistantAsk: (token: string, question: string, history: ApiAssistantHistoryTurn[] = [], signal?: AbortSignal, matterId?: string) =>
    request<ApiAssistantAnswer>(token, "/assistant/ask", {
      method: "POST",
      body: JSON.stringify({ question, history, timeZone: browserTimeZone(), ...(matterId ? { matterId } : {}) }),
      signal,
    }),
  /** Historial de conversaciones de la persona logueada (solo metadata), de la más nueva a la más vieja. */
  conversations: (token: string, cursor?: string, signal?: AbortSignal) =>
    request<{ conversations: ApiConversationSummary[]; nextCursor?: string }>(token, `/assistant/conversations${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { signal }),
  conversation: (token: string, conversationId: string, signal?: AbortSignal) =>
    request<ApiConversation>(token, `/assistant/conversations/${encodeURIComponent(conversationId)}`, { signal }),
  saveConversation: (token: string, conversationId: string, body: { messages: ApiStoredMessage[]; history: ApiAssistantHistoryTurn[] }, signal?: AbortSignal) =>
    request<void>(token, `/assistant/conversations/${encodeURIComponent(conversationId)}`, { method: "PUT", body: JSON.stringify(body), signal }),
  deleteConversation: (token: string, conversationId: string, signal?: AbortSignal) =>
    request<void>(token, `/assistant/conversations/${encodeURIComponent(conversationId)}`, { method: "DELETE", signal }),
  /** Avisos del asesor, del día más reciente al más viejo. `newCount` cuenta los que la persona todavía no vio, sea cual sea el filtro. */
  advisorMatters: (token: string, opts: { status?: ApiMatterStatus[]; days?: number } = {}, signal?: AbortSignal) => {
    const query = new URLSearchParams();
    if (opts.status?.length) query.set("status", opts.status.join(","));
    if (opts.days) query.set("days", String(opts.days));
    return request<{ matters: ApiMatter[]; newCount: number }>(token, `/advisor/matters${query.size ? `?${query}` : ""}`, { signal });
  },
  /** Marcar un aviso como visto o descartarlo (409 si ya se resolvió solo). */
  markAdvisorMatter: (token: string, id: string, status: "seen" | "dismissed", signal?: AbortSignal) =>
    request<{ matter: ApiMatter }>(token, `/advisor/matters/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ status }), signal }),
};
