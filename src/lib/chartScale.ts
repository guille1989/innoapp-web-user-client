import { amountFormat } from "../data/format";
import { AGG_LABELS, FIELD_LABELS } from "../data/widgetLabels";
import { isCountMetric } from "./aggregate";
import { effectiveTimeZone } from "./businessTimeZone";
import { isHoliday } from "./holidays";
import type { AggregateRow, Aggregation, Widget } from "../types";

/**
 * Escalas, ticks y fechas compartidos por las gráficas de los widgets. Las
 * claves de día ("2026-10-13") son días de calendario del NEGOCIO (o del
 * navegador si no hay zona): el backend agrupa con advisor.timeZone / ?tz=.
 */

export type TimeGranularity = "day" | "week" | "month";
export type RangePreset = "today" | "7d" | "30d" | "90d" | "week" | "month" | "quarter" | "semester" | "all" | "custom";

export const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `GET /widgets/{id}/data` solo barre desde el 1 de enero del año pasado
 * (`DEFAULT_YEAR_LOOKBACK` en queryBuilder.ts del backend) — antes de esa
 * fecha no hay datos que filtrar en el navegador.
 */
export function dataFloorKey(): string {
  const year = Number(localDateKey().slice(0, 4));
  return `${year - 1}-01-01`;
}

/**
 * Fecha local del negocio (`en-CA` → YYYY-MM-DD), o del navegador si no hay
 * zona configurada. `offsetDays` suma/resta días de calendario (no horas).
 * Debe coincidir con Ask / Athena (`advisor.timeZone`).
 */
export function localDateKey(offsetDays = 0, timeZone: string = effectiveTimeZone()): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return offsetDays === 0 ? today : addDays(today, offsetDays);
}

export function todayKey(timeZone?: string): string {
  return localDateKey(0, timeZone ?? effectiveTimeZone());
}

function toDate(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

export function addDays(key: string, days: number): string {
  const date = toDate(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function periodKey(dateKey: string, granularity: TimeGranularity): string {
  const date = toDate(dateKey);
  if (granularity === "week") date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  if (granularity === "month") date.setUTCDate(1);
  return date.toISOString().slice(0, 10);
}

function nextPeriodKey(key: string, granularity: TimeGranularity): string {
  const date = toDate(key);
  if (granularity === "day") date.setUTCDate(date.getUTCDate() + 1);
  if (granularity === "week") date.setUTCDate(date.getUTCDate() + 7);
  if (granularity === "month") date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

/** Último día que cubre el periodo que empieza en `key`. */
export function periodEndKey(key: string, granularity: TimeGranularity): string {
  return addDays(nextPeriodKey(key, granularity), -1);
}

export const RANGE_LABELS: Record<RangePreset, string> = {
  today: "Hoy", "7d": "7 días", "30d": "30 días", "90d": "90 días",
  week: "Esta semana", month: "Este mes", quarter: "Este trimestre", semester: "Este semestre",
  all: "Todo", custom: "Personalizado",
};

const PRESET_DAYS: Record<"today" | "7d" | "30d" | "90d", number> = { today: 1, "7d": 7, "30d": 30, "90d": 90 };

/**
 * Inicio del periodo de calendario en curso. Semana: el lunes, o el martes si el
 * lunes fue festivo (el festivo no cuenta como día de la semana). Mes, trimestre
 * y semestre arrancan el día 1 del mes que corresponde.
 */
/** Periodos de calendario que se pueden elegir: cuántos meses abarcan. */
export const UNIT_MONTHS = { month: 1, quarter: 3, semester: 6 } as const;
export type CalendarUnit = keyof typeof UNIT_MONTHS;

export function isCalendarUnit(preset: RangePreset): preset is CalendarUnit {
  return preset === "month" || preset === "quarter" || preset === "semester";
}

/** `YYYY-MM` desplazado `delta` meses. */
export function shiftMonths(monthKey: string, delta: number): string {
  const date = new Date(Date.UTC(Number(monthKey.slice(0, 4)), Number(monthKey.slice(5, 7)) - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

/** Primer mes (`YYYY-MM`) del mes/trimestre/semestre que contiene a `monthKey`. */
export function unitStartMonth(unit: CalendarUnit, monthKey: string): string {
  const size = UNIT_MONTHS[unit];
  const first = Math.floor((Number(monthKey.slice(5, 7)) - 1) / size) * size + 1;
  return `${monthKey.slice(0, 4)}-${String(first).padStart(2, "0")}`;
}

/** Último día del mes/trimestre/semestre que arranca en `anchor` (`YYYY-MM`). */
export function unitEndKey(unit: CalendarUnit, anchor: string): string {
  return addDays(`${shiftMonths(anchor, UNIT_MONTHS[unit])}-01`, -1);
}

/**
 * Inicio del periodo de calendario en curso. Semana: el lunes, o el martes si el
 * lunes fue festivo (el festivo no cuenta como día de la semana). Mes, trimestre
 * y semestre arrancan el día 1 del mes que corresponde.
 */
function calendarStart(preset: "week" | CalendarUnit, today: string): string {
  if (preset === "week") {
    const monday = periodKey(today, "week");
    const start = isHoliday(monday) ? addDays(monday, 1) : monday;
    return start <= today ? start : today;
  }
  return `${unitStartMonth(preset, today.slice(0, 7))}-01`;
}

export function resolveRange(
  preset: RangePreset,
  custom: { from?: string; to?: string; anchor?: string },
  firstKey: string | undefined,
  lastKey: string | undefined,
): { from: string; to: string } {
  const today = todayKey();
  if (preset === "custom" && custom.from && custom.to) {
    return custom.from <= custom.to ? { from: custom.from, to: custom.to } : { from: custom.to, to: custom.from };
  }
  if (preset === "all") {
    const to = lastKey && lastKey > today ? lastKey : today;
    return { from: firstKey ?? addDays(to, -29), to };
  }
  if (isCalendarUnit(preset) && custom.anchor && /^\d{4}-\d{2}$/.test(custom.anchor) && custom.anchor < calendarStart(preset, today).slice(0, 7)) {
    // Periodo ya cerrado: completo, del día 1 al último día.
    return { from: `${custom.anchor}-01`, to: unitEndKey(preset, custom.anchor) };
  }
  if (preset === "week" || preset === "month" || preset === "quarter" || preset === "semester") {
    return { from: calendarStart(preset, today), to: today };
  }
  const days = preset === "custom" ? 30 : PRESET_DAYS[preset];
  return { from: addDays(today, -(days - 1)), to: today };
}

/** Sumas y conteos rellenan los periodos vacíos con 0; promedio/máximo/mínimo los dejan como hueco. */
export function isAdditive(widget: Pick<Widget, "field" | "agg"> & Partial<Pick<Widget, "group">>): boolean {
  // Un ticket con dos productos pertenece a ambas categorías: no sumar sus conteos.
  if (widget.field === "event_count" && widget.group === "description") return false;
  return widget.field === "event_count" || widget.agg === "sum" || widget.agg === "count";
}

/** "42 tickets" / "suma de total" — lo que acompaña al número en tooltips y lectores de pantalla. */
export function metricLabel(widget: Pick<Widget, "field" | "agg">, value: number): string {
  if (widget.field === "event_count") return Math.round(value) === 1 ? "ticket" : "tickets";
  return `${AGG_LABELS[widget.agg].toLowerCase()} de ${FIELD_LABELS[widget.field].toLowerCase()}`;
}

/** El backend ignora la agregación en "event_count" (siempre cuenta tickets), así que acá también. */
function effectiveAgg(widget: Pick<Widget, "field" | "agg">): Aggregation {
  return widget.field === "event_count" ? "sum" : widget.agg;
}

export interface TimePoint {
  key: string;
  value: number | null;
}

export function buildTimeSeries(
  rows: AggregateRow[],
  widget: Pick<Widget, "field" | "agg">,
  range: { from: string; to: string },
  granularity: TimeGranularity,
): TimePoint[] {
  const agg = effectiveAgg(widget);
  const buckets = new Map<string, AggregateRow[]>();
  for (const row of rows) {
    if (!DAY_KEY.test(row.key) || row.key < range.from || row.key > range.to) continue;
    const key = periodKey(row.key, granularity);
    buckets.set(key, [...(buckets.get(key) ?? []), row]);
  }
  const empty = isAdditive(widget) ? 0 : null;
  const points: TimePoint[] = [];
  const last = periodKey(range.to, granularity);
  for (let key = periodKey(range.from, granularity); key <= last; key = nextPeriodKey(key, granularity)) {
    const values = buckets.get(key);
    points.push({ key, value: values ? reduceValues(values, agg) : empty });
  }
  return points;
}

function reduceValues(rows: AggregateRow[], agg: Aggregation): number | null {
  if (agg === "max") return Math.max(...rows.map((row) => row.value));
  if (agg === "min") return Math.min(...rows.map((row) => row.value));
  if (agg !== "avg") return rows.reduce((total, row) => total + row.value, 0);
  if (rows.length === 1) return rows[0].value;
  // Versiones anteriores de la API no enviaban pesos: no inventar una media.
  if (rows.some((row) => !Number.isFinite(row.sampleCount) || row.sampleCount! <= 0)) return null;
  const count = rows.reduce((total, row) => total + row.sampleCount!, 0);
  return rows.reduce((total, row) => total + row.value * row.sampleCount!, 0) / count;
}

/**
 * Marcas "redondas" para el eje Y (0, 10, 20…). `integer` evita marcas
 * fraccionarias en conteos — "2,5 tickets" no existe.
 */
export function niceTicks(minValue: number, maxValue: number, target: number, integer: boolean): number[] {
  const low = Math.min(0, minValue);
  const high = maxValue > low ? maxValue : low + 1;
  const rough = (high - low) / Math.max(1, target);
  const power = 10 ** Math.floor(Math.log10(rough));
  const multipliers = integer && power < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  let step = multipliers.map((m) => m * power).find((candidate) => candidate >= rough) ?? 10 * power;
  if (integer) step = Math.max(1, Math.round(step));
  const ticks: number[] = [];
  for (let tick = Math.floor(low / step) * step; tick < high + step / 2; tick += step) ticks.push(Number(tick.toFixed(10)));
  if (ticks[ticks.length - 1] < high) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

const NICE_TICK_STEPS: Record<TimeGranularity, number[]> = {
  day: [1, 2, 3, 7, 14, 28, 56, 91, 182],
  week: [1, 2, 4, 8, 13, 26, 52],
  month: [1, 2, 3, 6, 12, 24],
};

/**
 * Qué puntos del eje X llevan fecha. Se cuenta hacia atrás desde el último
 * punto para que el periodo más reciente siempre tenga su etiqueta, con un
 * paso "de calendario" (cada día, cada semana, cada 2 semanas…) que entra
 * en el ancho disponible.
 */
export function pickTickIndices(count: number, maxTicks: number, granularity: TimeGranularity): number[] {
  if (count === 0) return [];
  const limit = Math.max(1, maxTicks);
  const step = NICE_TICK_STEPS[granularity].find((candidate) => Math.ceil(count / candidate) <= limit) ?? Math.ceil(count / limit);
  const indices: number[] = [];
  for (let index = count - 1; index >= 0; index -= step) indices.push(index);
  return indices.reverse();
}

const DAY_TICK = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const MONTH_TICK = new Intl.DateTimeFormat("es-ES", { month: "short", year: "2-digit", timeZone: "UTC" });
const DAY_FULL = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const MONTH_FULL = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

export function tickLabel(key: string, granularity: TimeGranularity): string {
  return (granularity === "month" ? MONTH_TICK : DAY_TICK).format(toDate(key));
}

export function fullPeriodLabel(key: string, granularity: TimeGranularity): string {
  if (granularity === "day") return DAY_FULL.format(toDate(key));
  if (granularity === "month") return MONTH_FULL.format(toDate(key));
  return `Semana del ${DAY_TICK.format(toDate(key))} al ${DAY_TICK.format(toDate(addDays(key, 6)))}`;
}

export function shortRangeLabel(from: string, to: string): string {
  return `${DAY_TICK.format(toDate(from))} – ${DAY_TICK.format(toDate(to))}`;
}

/** Desde acá las etiquetas se compactan: "1.250" se lee entero, "1,3 M" no. */
const COMPACT_FROM = 10_000;

function compactNumber(value: number, currency?: string): string {
  const locale = amountFormat().locale ?? "es-AR";
  const compact = Math.abs(value) >= COMPACT_FROM;
  const options: Intl.NumberFormatOptions = {
    ...(compact ? { notation: "compact" as const, maximumFractionDigits: 1 } : { maximumFractionDigits: currency ? 0 : 1 }),
    ...(currency ? { style: "currency" as const, currency, minimumFractionDigits: 0 } : {}),
  };
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    // currency/locale inválidos en la ficha: número sin símbolo, como fmtAmount.
    return new Intl.NumberFormat("es-AR", compact ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 1 }).format(value);
  }
}

/** Marcas del eje: sin símbolo de moneda (se repetiría en cada marca y le quita ancho a la gráfica). */
export function fmtAxis(value: number): string {
  return compactNumber(value);
}

/** Etiquetas sobre la gráfica y centro de la dona: los montos llevan la moneda configurada. */
export function fmtLabel(metric: Pick<Widget, "field" | "agg">, value: number): string {
  return compactNumber(value, isCountMetric(metric) ? undefined : amountFormat().currency);
}

/** Ancla de un texto SVG centrado en `x` para que no se salga del lienzo. */
export function fitAnchor(x: number, textWidth: number, canvasWidth: number): "start" | "middle" | "end" {
  if (x - textWidth / 2 < 0) return "start";
  return x + textWidth / 2 > canvasWidth ? "end" : "middle";
}

/** Extremos horizontales de un texto anclado en `x`. */
export function textSpan(x: number, textWidth: number, canvasWidth: number): [number, number] {
  const anchor = fitAnchor(x, textWidth, canvasWidth);
  const left = anchor === "start" ? x : anchor === "end" ? x - textWidth : x - textWidth / 2;
  return [left, left + textWidth];
}
