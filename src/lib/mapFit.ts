/**
 * Zona del mapa de agentes que no tapan la cabecera, el panel ni la leyenda.
 * El encuadre usa estos márgenes para que ningún agente quede escondido.
 */
export interface Box { left: number; top: number; right: number; bottom: number }
export interface MapInsets { topLeft: [number, number]; bottomRight: [number, number]; freeHeight: number }

/** Aire alrededor de la zona libre: el marcador y su halo no quedan al borde. */
const MARGIN = 24;
/** Ancho mínimo a la izquierda del panel para tratarlo como columna lateral. */
const MIN_SIDE_WIDTH = 240;
/** Con menos alto libre que este no tiene sentido encuadrar detrás del panel. */
const MIN_FIT_HEIGHT = 60;
/** Con menos alto libre que este, el panel arranca plegado. */
export const MIN_OPEN_FREE_HEIGHT = 120;

export function mapInsets(map: Box, obstacles: { headerBottom?: number; panel?: Box; legendTop?: number }): MapInsets {
  const { headerBottom, panel, legendTop } = obstacles;
  let top = headerBottom === undefined ? 0 : headerBottom - map.top;
  const bottom = legendTop === undefined ? 0 : map.bottom - legendTop;
  let right = 0;
  if (panel) {
    if (panel.left - map.left >= MIN_SIDE_WIDTH) right = map.right - panel.left;
    else top = Math.max(top, panel.bottom - map.top);
  }
  const freeHeight = map.bottom - map.top - top - bottom;
  // En una franja baja el margen se reduce para no comerse el espacio que queda.
  const marginY = Math.max(10, Math.min(MARGIN, freeHeight / 5));
  return {
    topLeft: [MARGIN, Math.round(top + marginY)],
    bottomRight: [Math.round(right + MARGIN), Math.round(bottom + marginY)],
    freeHeight,
  };
}

/** Mide los elementos flotantes de la vista de agentes. */
export function measureMapInsets(view: Element): MapInsets {
  const rect = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
  const map = view.getBoundingClientRect();
  const obstacles = {
    headerBottom: rect(".view-switcher")?.bottom,
    panel: view.querySelector(".agents-panel")?.getBoundingClientRect(),
    legendTop: view.querySelector(".map-legend")?.getBoundingClientRect().top,
  };
  const insets = mapInsets(map, obstacles);
  // Panel a pantalla completa (o casi): se encuadra como si no estuviera.
  return insets.freeHeight >= MIN_FIT_HEIGHT ? insets : mapInsets(map, { ...obstacles, panel: undefined });
}
