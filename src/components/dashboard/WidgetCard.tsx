import { formatWidgetValue } from "../../lib/aggregate";
import { AGG_LABELS, FIELD_LABELS } from "../../data/widgetLabels";
import { periodProjection, usePeriod } from "../../lib/periodFilter";
import { IconTrash } from "../icons";
import { BarChart } from "./charts/BarChart";
import { DonutChart } from "./charts/DonutChart";
import { HourlyChart } from "./charts/HourlyChart";
import { LineChart } from "./charts/LineChart";
import { WidgetTable } from "./charts/WidgetTable";
import type { BusinessEvent, Widget } from "../../types";

interface WidgetCardProps {
  widget: Widget;
  events: BusinessEvent[];
  onRemove: (id: string) => void;
  onDragStart: (e: React.PointerEvent) => void;
  onResizeStart: (e: React.PointerEvent) => void;
}

const TYPE_TAG: Record<Widget["type"], string> = { kpi: "KPI", bar: "Barras", line: "Línea", donut: "Dona", table: "Tabla" };

export function WidgetCard({ widget: w, onRemove, onDragStart, onResizeStart }: WidgetCardProps) {
  return (
    <article className="widget glass">
      <header className="widget-head" onPointerDown={onDragStart}>
        <div className="drag-dots"><i /><i /><i /></div>
        <div className="widget-label"><span className={`widget-type-tag ${w.type}`}>{TYPE_TAG[w.type]}</span><span>{w.title}</span></div>
        <button className="widget-remove" onPointerDown={(e) => e.stopPropagation()} onClick={() => onRemove(w.id)} aria-label={`Quitar widget ${w.title}`}><IconTrash /></button>
      </header>
      {(w.dataStatus === "stale" || w.dataStatus === "error") && (
        <div className="widget-data-notice" role="status" title={w.dataError}>
          {w.dataStatus === "stale"
            ? "Datos sin actualizar" + (w.updatedAt ? " · " + new Date(w.updatedAt).toLocaleString("es-ES") : "")
            : "No se pudieron consultar los datos"}
        </div>
      )}
      <div className="widget-body">
        {w.dataStatus === "loading" && <span className="widget-empty">Consultando datos…</span>}
        {w.dataStatus !== "loading" && w.dataStatus !== "error" && w.type === "kpi" && <KpiBody widget={w} />}
        {w.dataStatus !== "loading" && w.dataStatus !== "error" && (
          <>
            {w.type === "bar" && <BarChart widget={w} />}
            {w.type === "line" && (w.group === "hour" ? <HourlyChart widget={w} /> : <LineChart widget={w} />)}
            {w.type === "donut" && <DonutChart widget={w} />}
            {w.type === "table" && <WidgetTable widget={w} />}
          </>
        )}
      </div>
      <button className="resize-handle" onPointerDown={onResizeStart} aria-label={`Redimensionar ${w.title}`}><span>⌟</span></button>
    </article>
  );
}

function KpiBody({ widget: w }: { widget: Widget }) {
  const [period] = usePeriod();
  const value = w.data?.[0]?.value;
  if (value === undefined) return <span className="widget-empty">{period.preset === "all" ? "Sin datos para esta métrica" : "Sin datos en este período"}</span>;
  const secondary = w.secondaryField ? w.secondaryData?.[0]?.value : undefined;
  // Promedio diario × días del período completo: proyección lineal (supone que cada día vende igual).
  const projection = w.agg === "daily_avg" ? periodProjection(period) : null;
  return <div className="kpi-body"><div className="kpi-value mono">{formatWidgetValue(w, value)}{secondary !== undefined && w.secondaryField && <span className="kpi-secondary"> / {formatWidgetValue({ field: w.secondaryField, agg: w.secondaryAgg }, secondary)} {w.secondaryField === "quantity" ? "unidades" : FIELD_LABELS[w.secondaryField].toLowerCase()}</span>}</div>{projection && <div className="kpi-projection">Proyección del {projection.noun} · <span className="mono">{formatWidgetValue(w, value * projection.days)}</span></div>}<div className="kpi-sub"><span className="trend-dot" />{w.field === "event_count" ? "conteo" : AGG_LABELS[w.agg].toLowerCase()} · {w.dataStatus === "stale" ? "último resultado válido" : w.dataLabel ?? "datos confirmados"}</div></div>;
}
