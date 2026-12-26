import assert from "node:assert/strict";
import test from "node:test";
import { mapInsets } from "../src/lib/mapFit.ts";

const box = (left, top, right, bottom) => ({ left, top, right, bottom });

test("en escritorio el panel reserva la columna de la derecha", () => {
  const insets = mapInsets(box(0, 0, 1440, 900), { headerBottom: 55, panel: box(924, 72, 1424, 532), legendTop: 845 });
  assert.ok(insets.bottomRight[0] >= 1440 - 924);
  assert.ok(insets.topLeft[1] >= 55 && insets.topLeft[1] < 100);
});

test("en el celular el panel reserva la franja de arriba", () => {
  const insets = mapInsets(box(0, 0, 375, 812), { headerBottom: 49, panel: box(11, 65, 364, 518), legendTop: 680 });
  assert.ok(insets.topLeft[1] > 518);
  assert.ok(812 - insets.bottomRight[1] < 680);
  assert.ok(812 - insets.bottomRight[1] > insets.topLeft[1], "queda zona libre");
  assert.equal(insets.freeHeight, 162);
});
