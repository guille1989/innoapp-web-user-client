import assert from "node:assert/strict";
import test from "node:test";
import { isUnbreakableCell, parseMessageBlocks, splitUnbreakable } from "../src/lib/markdownTables.ts";

const answer = `Aquí están los **clientes**:

| Cliente | Total |
|---------|-------|
| D1 S A S | 311.819.056 |
| MIGAN CAPITAL S.A.S. | 3.881.800 |

Fin.`;

test("separa texto y tabla, y alinea a la derecha las columnas numéricas", () => {
  const blocks = parseMessageBlocks(answer);
  assert.equal(blocks.length, 3);
  assert.deepEqual(blocks[0], { type: "text", text: "Aquí están los **clientes**:" });
  assert.deepEqual(blocks[1], {
    type: "table",
    header: ["Cliente", "Total"],
    align: ["left", "right"],
    rows: [["D1 S A S", "311.819.056"], ["MIGAN CAPITAL S.A.S.", "3.881.800"]],
  });
  assert.deepEqual(blocks[2], { type: "text", text: "Fin." });
});

test("sin tabla devuelve un único bloque de texto", () => {
  assert.deepEqual(parseMessageBlocks("a | b\nsolo texto"), [{ type: "text", text: "a | b\nsolo texto" }]);
});

test("respeta la alineación explícita y rellena celdas faltantes", () => {
  const [table] = parseMessageBlocks("| A | B |\n|:--|:-:|\n| 1 |");
  assert.deepEqual(table, { type: "table", header: ["A", "B"], align: ["left", "center"], rows: [["1", ""]] });
});

test("una barra sin fila separadora no es tabla", () => {
  assert.equal(parseMessageBlocks("| solo una línea |\notra").length, 1);
});

test("montos, cantidades, porcentajes y fechas cortas no se parten; los nombres largos sí", () => {
  for (const cell of ["$ 128.450.000", "-$ 12.500", "COP 7.000", "**$ 9.800**", "12.450", "62,5 %", "12 dic 2026", "2026-12-13", "14/12/2026"]) {
    assert.equal(isUnbreakableCell(cell), true, cell);
  }
  for (const cell of ["Arepa", "Empanada de carne desmechada con ají de la casa", "Jugo natural de maracuyá en leche 400 ml"]) {
    assert.equal(isUnbreakableCell(cell), false, cell);
  }
});

test("en celdas largas, cada monto, cantidad, porcentaje y fecha queda entero", () => {
  const cases = {
    "16 dic 2026 – 22 dic 2026": ["16 dic 2026", "22 dic 2026"],
    "$ 12.500.000 (15 facturas)": ["$ 12.500.000", "15 facturas"],
    "sábado, 26 de diciembre de 2026": ["26 de diciembre de 2026"],
    "Jugo de maracuyá en leche 400 ml, subió 12,5 %": ["400 ml", "12,5 %"],
    "Entre -$ 1.200.000 y COP 3.400.000 al 2026-12-26": ["-$ 1.200.000", "COP 3.400.000", "2026-12-26"],
    "Última venta 14/12/2026 a las 3:45 p. m.": ["14/12/2026", "3:45 p. m."],
  };
  for (const [cell, kept] of Object.entries(cases)) {
    const parts = splitUnbreakable(cell);
    assert.deepEqual(parts.filter((part) => part.keep).map((part) => part.text), kept, cell);
    assert.equal(parts.map((part) => part.text).join(""), cell);
  }
  assert.deepEqual(splitUnbreakable("Empanada de la casa"), [{ text: "Empanada de la casa", keep: false }]);
});
