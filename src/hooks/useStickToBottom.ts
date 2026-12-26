import { useCallback, useLayoutEffect, useRef } from "react";
import { nextPinned } from "../lib/stickToBottom";

/**
 * Mantiene un hilo de chat al final, también cuando el contenido crece tarde (aviso de una tabla,
 * botones de un reporte, fuentes). Si la persona subió a leer, ese crecimiento no la mueve; un
 * mensaje nuevo o volver a la vista sí la bajan.
 *
 * Devuelve el ref del contenedor con scroll, cuyo primer hijo debe envolver todo el contenido.
 */
export function useStickToBottom(lastMessageId: number | undefined, active: boolean) {
  const node = useRef<HTMLDivElement | null>(null);
  const pinned = useRef(true);
  const lastTop = useRef(0);

  const toBottom = useCallback(() => {
    const el = node.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    lastTop.current = el.scrollTop;
  }, []);

  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    node.current = el;
    pinned.current = true;
    const onScroll = () => {
      pinned.current = nextPinned(pinned.current, lastTop.current, el);
      lastTop.current = el.scrollTop;
    };
    // Avisa antes de pintar, así que el ajuste no se ve como un salto. Mover el scroll no cambia
    // tamaños: no se realimenta.
    const observer = new ResizeObserver(() => { if (pinned.current) toBottom(); });
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", onScroll);
      node.current = null;
    };
  }, [toBottom]);

  useLayoutEffect(() => {
    pinned.current = true;
    toBottom();
  }, [lastMessageId, active, toBottom]);

  return ref;
}
