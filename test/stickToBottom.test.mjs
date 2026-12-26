import { test } from "node:test";
import assert from "node:assert/strict";
import { nextPinned } from "../src/lib/stickToBottom.ts";

const at = (scrollTop, scrollHeight = 1000) => ({ scrollTop, scrollHeight, clientHeight: 400 });

test("subir a leer suelta el final", () => {
  assert.equal(nextPinned(true, 600, at(350)), false);
});

test("llegar abajo vuelve a pegar, con margen para fracciones de píxel", () => {
  assert.equal(nextPinned(false, 350, at(600)), true);
  assert.equal(nextPinned(false, 350, at(598.5)), true);
});

test("el contenido que crece sin que la persona suba no suelta el final", () => {
  assert.equal(nextPinned(true, 600, at(600, 1041)), true);
});

test("bajar sin llegar al final no vuelve a pegar", () => {
  assert.equal(nextPinned(false, 100, at(300)), false);
});
