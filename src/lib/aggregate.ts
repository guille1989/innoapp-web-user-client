import { fmtAmount, fmtCount } from "../data/format";
import type {
  Aggregation,
  AggregatableField,
  AggregateRow,
  BusinessEvent,
  GroupField,
} from "../types";

/**
 * Valor de una métrica de widget. Los montos llevan la moneda del negocio si
 * está configurada; los conteos (de tickets, o `count` sobre cualquier campo) y
 * las cantidades de unidades nunca la llevan. La métrica secundaria de un KPI
 * se pasa con su propio campo y agregación.
 */
export function formatWidgetValue(metric: { field: AggregatableField; agg?: Aggregation }, value: number): string {
  return isCountMetric(metric) ? fmtCount(value) : fmtAmount(value);
}

/** Conteos y cantidades: nunca llevan moneda. */
export function isCountMetric(metric: { field: AggregatableField; agg?: Aggregation }): boolean {
  return metric.field === "event_count" || metric.field === "quantity" || metric.agg === "count";
}

const GROUP_KEY: Record<GroupField, (e: BusinessEvent) => string> = {
  port: (e) => e.robot,
  agent: () => "Sin dato",
  status: (e) => e.meta.label,
  parsedBy: () => "Sin dato",
  description: () => "Sin dato",
  customer: () => "Sin dato",
  seller: () => "Sin dato",
  paymentMethod: (e) => (e.eventType === "venta" && e.medioPago) || "Sin dato",
  // Mismas claves que el backend: hora "00"–"23" y día ISO de la semana "1" (lunes)–"7" (domingo).
  hourOfDay: (e) => String(new Date(e.ts).getHours()).padStart(2, "0"),
  weekday: (e) => String(((new Date(e.ts).getDay() + 6) % 7) + 1),
  day: (e) => new Date(e.ts).toISOString().slice(0, 10),
  // Hora local, igual que las claves "YYYY-MM-DD HH" que arma el backend con ?tz=.
  hour: (e) => {
    const d = new Date(e.ts);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}`;
  },
};

function fieldValue(e: BusinessEvent, field: AggregatableField): number | undefined {
  if (field === "event_count") return 1;
  if (field === "total") return "monto" in e ? e.monto : undefined;
  if (field === "quantity") return e.eventType === "venta" ? e.items : undefined;
  return undefined;
}

function reduce(vals: number[], agg: Aggregation): number {
  if (!vals.length) return 0;
  if (agg === "sum") return vals.reduce((a, b) => a + b, 0);
  if (agg === "avg") return vals.reduce((a, b) => a + b, 0) / vals.length;
  if (agg === "max") return Math.max(...vals);
  if (agg === "count") return vals.length;
  return Math.min(...vals);
}

export function aggregateValue(
  events: BusinessEvent[],
  field: AggregatableField,
  agg: Aggregation
): number {
  const vals = events
    .map((e) => fieldValue(e, field))
    .filter((v): v is number => v !== undefined);
  if (field === "event_count") return vals.length;
  return reduce(vals, agg);
}

export function aggregateByGroup(
  events: BusinessEvent[],
  field: AggregatableField,
  agg: Aggregation,
  group: GroupField
): AggregateRow[] {
  const buckets = new Map<string, number[]>();
  const keyOf = GROUP_KEY[group];
  for (const e of events) {
    const v = fieldValue(e, field);
    if (v === undefined) continue;
    const key = keyOf(e);
    const arr = buckets.get(key) ?? [];
    arr.push(v);
    buckets.set(key, arr);
  }
  const rows: AggregateRow[] = Array.from(buckets.entries()).map(([key, vals]) => ({
    key,
    value: field === "event_count" ? vals.length : reduce(vals, agg),
  }));
  rows.sort(group === "day" || group === "hour" ? (a, b) => a.key.localeCompare(b.key) : (a, b) => b.value - a.value);
  return group === "day" || group === "hour" ? rows : rows.slice(0, 6);
}

export function topGroup(
  events: BusinessEvent[],
  field: AggregatableField,
  agg: Aggregation,
  group: GroupField
): AggregateRow | null {
  const rows = aggregateByGroup(events, field, agg, group);
  return rows.length ? rows[0] : null;
}
