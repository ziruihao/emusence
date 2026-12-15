import { test } from "node:test";
import assert from "node:assert/strict";
import { Waves } from "../src/waves.mjs";

test("a drop spreads beyond its footprint and settles", () => {
  const tank = new Waves(180, 120);
  tank.drop(90, 60, 2);
  for (let i = 0; i < 16; i++) tank.advance(1 / 60);
  assert.notEqual(tank.pixels[(20 * tank.w + 40) * 2], 128);
  for (let i = 0; i < 400; i++) tank.advance(1 / 60);
  assert(tank.pixels.every((value) => value === 128));
});

test("paired 60 Hz steps match one 30 Hz frame, including overlapping drops", () => {
  const a = new Waves(300, 160),
    b = new Waves(300, 160);
  for (const tank of [a, b]) {
    tank.drop(120, 85, 1.5);
    tank.drop(156, 85, 2);
  }
  for (let i = 0; i < 30; i++) a.advance(1 / 30);
  for (let i = 0; i < 60; i++) b.advance(1 / 60);
  assert.deepEqual(a.current, b.current);
  assert.deepEqual(a.pixels, b.pixels);
});

test("a touch at the corner cannot wrap into the opposite edge", () => {
  const tank = new Waves(180, 120);
  tank.drop(0, 0, 2.8);
  tank.advance(1 / 60);
  assert(tank.pixels.some((value) => value !== 128));
  assert(tank.pixels.slice(-tank.w * 2).every((value) => value === 128));
});
