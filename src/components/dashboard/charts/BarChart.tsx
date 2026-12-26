import { useState } from "react";
import { formatWidgetValue } from "../../../lib/aggregate";
import { fmtLabel, isAdditive, metricLabel } from "../../../lib/chartScale";
import { usePeriod } from "../../../lib/periodFilter";
import { ChartTooltip } from "./ChartTooltip";
import { useElementSize } from "./useElementSize";
import { useWidgetFontScale } from "../fontScale";
import type { Widget } from "../../../types";

// Alto de fila a escala 1; el CSS (.bar-row) lo multiplica por --wfs igual que acá.
const ROW_HEIGHT = 26;
// La etiqueta va en JetBrains Mono 10px: ~6px por carácter, más la separación.
const VALUE_CHAR_PX = 6;
const VALUE_GAP = 8;

/**
 * Barras horizontales: las categorías (productos, puertos, estados) son
 * texto y se leen enteras a la izquierda en vez de cortadas a 7px bajo una
 * columna. El backend ya las manda ordenadas de mayor a menor; se muestran
 * todas y la lista hace scroll cuando no entran en el alto del widget. El
 * tooltip queda fuera del área con scroll para acomodarse al alto visible
 * (debajo de la fila si entra, si no encima), no al de la lista entera.
 */
export function BarChart({ widget: w }: { widget: Widget }) {
  const scale = useWidgetFontScale();
  const rowHeight = ROW_HEIGHT * scale;
  const [period] = usePeriod();
  const [chartRef, size] = useElementSize<HTMLDivElement>();
  const [scrollTop, setScrollTop] = useState(0);
  const [hover, setHover] = useState<{ index: number; x: number } | null>(null);

  // Las barras llegan agrupadas por categoría y ya vienen filtradas por el
  // período global: `useCloudData` lo manda al backend en cada consulta.
  const rows = w.data ?? [];

  const max = Math.max(...rows.map((row) => Math.abs(row.value)), 0) || 1;
  const labels = rows.map((row) => fmtLabel(w, row.value));
  // La columna del valor se reserva según la etiqueta más larga, para que no se corte.
  const valueColumn = Math.max(0, ...labels.map((label) => label.length)) * VALUE_CHAR_PX * scale + VALUE_GAP;
  const additive = isAdditive(w);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const active = hover && hover.index < rows.length ? hover.index : null;
  const activeRow = active !== null ? rows[active] : undefined;
  const activeTop = active !== null ? active * rowHeight - scrollTop : 0;
  const pointerX = (e: React.PointerEvent<HTMLElement>, list: Element | null) => e.clientX - (list?.getBoundingClientRect().left ?? 0);

  if (rows.length === 0) {
    return (
      <div className="bar-chart">
        <div className="bar-body"><div className="bar-list"><span className="widget-empty">{period.preset === "all" ? "Sin datos para esta agrupación" : "Sin datos en este período"}</span></div></div>
      </div>
    );
  }

  return (
    <div className="bar-chart">
      <div
        className="bar-body"
        ref={chartRef}
        onPointerMove={(e) => { if (hover) setHover({ ...hover, x: pointerX(e, e.currentTarget) }); }}
        onPointerLeave={() => setHover(null)}
      >
        <div className="bar-list" onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
          {rows.map((row, index) => {
            const ratio = Math.max(0, row.value) / max;
            return (
              <div
                key={row.key}
                className={`bar-row${active === index ? " active" : ""}${active !== null && active !== index ? " dimmed" : ""}`}
                tabIndex={0}
                aria-label={`${w.keyLabels?.[row.key] ?? row.key}:${formatWidgetValue(w, row.value)} ${metricLabel(w, row.value)}`}
                onPointerEnter={(e) => setHover({ index, x: pointerX(e, e.currentTarget.parentElement) })}
                onFocus={() => setHover((current) => (current?.index === index ? current : { index, x: size.width / 2 }))}
                onBlur={() => setHover(null)}
              >
                <span className="bar-row-label">{w.keyLabels?.[row.key] ?? row.key}</span>
                <span className="bar-row-track">
                  <i style={{ width: `calc((100% - ${valueColumn}px) * ${ratio.toFixed(4)})` }} />
                  <b>{labels[index]}</b>
                </span>
              </div>
            );
          })}
        </div>
        {activeRow && hover && active !== null && size.height > 0 && (
          <ChartTooltip
            x={hover.x}
            y={activeTop + rowHeight / 2}
            avoid={{ top: activeTop, bottom: activeTop + rowHeight }}
            containerWidth={size.width}
            containerHeight={size.height}
            value={formatWidgetValue(w, activeRow.value)}
            unit={metricLabel(w, activeRow.value)}
            label={w.keyLabels?.[activeRow.key] ?? activeRow.key}
            extra={additive && total > 0 ? `${((activeRow.value / total) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}% del total` : undefined}
          />
        )}
      </div>
    </div>
  );
}
