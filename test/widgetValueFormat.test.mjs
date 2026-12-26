import assert from "node:assert/strict";
import test from "node:test";
import { configureAmountFormat } from "../src/data/format.ts";
import { formatWidgetValue } from "../src/lib/aggregate.ts";

const MONEY_FIELDS = ["total", "subtotal", "unitPrice", "discount", "tip", "tax"];
const plain = /^1\.871$/;

test("sin moneda: conteos, cantidades y montos se ven como número con miles", () => {
  configureAmountFormat({});
  for (const field of ["event_count", "quantity", ...MONEY_FIELDS]) {
    assert.match(formatWidgetValue({ field, agg: "sum" }, 1871), plain, field);
  }
});

test("con COP: conteos y cantidades no llevan moneda", () => {
  configureAmountFormat({ currency: "COP", locale: "es-CO" });
  for (const agg of ["sum", "avg", "max", "min", "count", "daily_avg", undefined]) {
    assert.match(formatWidgetValue({ field: "event_count", agg }, 1871), plain);
    assert.match(formatWidgetValue({ field: "quantity", agg }, 1871), plain);
  }
  configureAmountFormat({});
});

test("con COP: los montos llevan moneda, salvo cuando la agregación es un conteo", () => {
  configureAmountFormat({ currency: "COP", locale: "es-CO" });
  for (const field of MONEY_FIELDS) {
    assert.match(formatWidgetValue({ field, agg: "sum" }, 1871), /^\$\s1\.871$/, field);
    assert.match(formatWidgetValue({ field, agg: "count" }, 1871), plain, field);
  }
  configureAmountFormat({});
});

test("el conteo conserva el redondeo y usa el locale configurado", () => {
  configureAmountFormat({ currency: "USD", locale: "en-US" });
  assert.equal(formatWidgetValue({ field: "quantity", agg: "avg" }, 1870.6), "1,871");
  assert.equal(formatWidgetValue({ field: "event_count", agg: "count" }, 0), "0");
  configureAmountFormat({});
});
