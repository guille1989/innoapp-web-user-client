import assert from "node:assert/strict";
import test from "node:test";
import { configureAmountFormat } from "../src/data/format.ts";
import { fitAnchor, fmtAxis, fmtLabel, textSpan } from "../src/lib/chartScale.ts";

const money = { field: "total", agg: "sum" };
const plain = (text) => text.replace(/\s/g, " ");

test("con COP: las etiquetas de montos llevan moneda, compactas desde 10.000", () => {
  configureAmountFormat({ currency: "COP", locale: "es-CO" });
  assert.equal(plain(fmtLabel(money, 9800)), "$ 9.800");
  assert.match(fmtLabel(money, 128_450_000), /^\$\s?128,5\sM$/);
  assert.match(fmtLabel(money, -12_500), /^-\$\s?12,5\sk$/);
  configureAmountFormat({});
});

test("con COP: conteos, cantidades y agregación count van sin moneda", () => {
  configureAmountFormat({ currency: "COP", locale: "es-CO" });
  for (const metric of [{ field: "event_count", agg: "sum" }, { field: "quantity", agg: "avg" }, { field: "total", agg: "count" }]) {
    assert.doesNotMatch(fmtLabel(metric, 1871), /\$/);
    assert.doesNotMatch(fmtLabel(metric, 128_450), /\$/);
  }
  configureAmountFormat({});
});

test("las marcas del eje nunca llevan símbolo", () => {
  configureAmountFormat({ currency: "COP", locale: "es-CO" });
  assert.doesNotMatch(fmtAxis(20_000_000), /\$/);
  configureAmountFormat({});
});

test("usa el locale configurado", () => {
  configureAmountFormat({ currency: "USD", locale: "en-US" });
  assert.equal(fmtLabel(money, 1_234_567), "$1.2M");
  assert.equal(fmtAxis(1_234_567), "1.2M");
  configureAmountFormat({});
});

test("sin moneda se ve como antes", () => {
  configureAmountFormat({});
  assert.equal(fmtLabel(money, 1250), "1.250");
  assert.match(fmtLabel(money, 1_300_000), /^1,3\sM$/);
  assert.equal(fmtAxis(12.5), "12,5");
});

test("moneda inválida en la ficha: número sin símbolo en vez de fallar", () => {
  configureAmountFormat({ currency: "NOPE!", locale: "es-CO" });
  assert.equal(fmtLabel(money, 1250), "1.250");
  configureAmountFormat({});
});

test("las etiquetas cerca de un borde se anclan hacia adentro", () => {
  assert.equal(fitAnchor(10, 60, 300), "start");
  assert.equal(fitAnchor(290, 60, 300), "end");
  assert.equal(fitAnchor(150, 60, 300), "middle");
  assert.deepEqual(textSpan(290, 60, 300), [230, 290]);
});
