/** Margen para dar por "al final" un scroll: el zoom del navegador deja fracciones de píxel. */
const END_SLACK = 2;

export interface ScrollMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

/**
 * Tras un evento de scroll, ¿el hilo sigue pegado al final? Llegar abajo lo pega y subir lo suelta.
 * Que quede distancia sin haber subido no lo suelta: es contenido que creció.
 */
export function nextPinned(pinned: boolean, previousTop: number, { scrollTop, scrollHeight, clientHeight }: ScrollMetrics): boolean {
  if (scrollHeight - clientHeight - scrollTop <= END_SLACK) return true;
  return scrollTop < previousTop ? false : pinned;
}
