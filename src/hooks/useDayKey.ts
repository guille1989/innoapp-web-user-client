import { useSyncExternalStore } from "react";
import { msUntilNextDay } from "../lib/messageTime";

const dayKey = () => new Date().toDateString();

// Un solo temporizador hasta la medianoche. Al volver a la pestaña se revisa de nuevo, porque el
// navegador puede frenar los temporizadores mientras está en segundo plano o el equipo dormido.
function subscribe(onChange: () => void) {
  let timer: number;
  const schedule = () => {
    timer = window.setTimeout(() => { onChange(); schedule(); }, msUntilNextDay() + 1000);
  };
  schedule();
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** Vuelve a pintar el componente cuando cambia el día, para que "Hoy" y "Ayer" no queden viejos. */
export function useDayKey() {
  return useSyncExternalStore(subscribe, dayKey);
}
