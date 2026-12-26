/**
 * Mensajes para cuando el servidor no manda uno propio. Sin códigos y diciendo
 * qué hacer. El de 429 no puede mencionar "hoy" ni "mañana": el asistente lee
 * esas palabras en el texto del servidor para saber si se agotó el cupo del día.
 */
export const NETWORK_ERROR_MESSAGE = "No pudimos conectarnos. Revisa tu conexión a internet e inténtalo de nuevo.";

export const UNREADABLE_RESPONSE_MESSAGE = "No pudimos leer la respuesta del servidor. Inténtalo de nuevo en unos segundos.";

/** Texto del servidor que solo dice que falló la autenticación: no le sirve a la persona. */
const GENERIC_AUTH_TEXT = new Set(["no autenticado", "unauthorized", "forbidden"]);

function defaultMessage(status: number): string {
  if (status === 401) return "Tu sesión venció. Cierra sesión y vuelve a entrar.";
  if (status === 403) return "No tienes acceso a esta información. Cierra sesión y vuelve a entrar; si sigue igual, avisa a quien administra tu cuenta.";
  if (status === 404) return "No encontramos lo que buscabas. Actualiza la página e inténtalo de nuevo.";
  if (status === 429) return "Hiciste muchas solicitudes seguidas. Espera un minuto e inténtalo de nuevo.";
  if (status === 408 || status === 504) return "La consulta tardó demasiado en responder. Inténtalo de nuevo en unos segundos.";
  if (status >= 500) return "Tuvimos un problema en el servidor. Inténtalo de nuevo en unos minutos.";
  return "No pudimos completar la solicitud. Inténtalo de nuevo.";
}

export function httpErrorMessage(status: number, serverText?: unknown): string {
  const text = typeof serverText === "string" ? serverText.trim() : "";
  const generic = (status === 401 || status === 403) && GENERIC_AUTH_TEXT.has(text.toLowerCase());
  return text && !generic ? text : defaultMessage(status);
}
