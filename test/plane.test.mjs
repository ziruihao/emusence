import { test } from "node:test";
import assert from "node:assert/strict";
import { plane, pondFrame, toPlane } from "../src/plane.mjs";

test("the local projection follows the lakebed at every screen position", () => {
  for (const [width, height] of [
    [1440, 800],
    [375, 812],
  ]) {
    function bed(x, y) {
      const d = plane.distance + (plane.recession * y) / height;
      return [(x - width / 2) / d, (plane.tilt * y) / d];
    }
    for (const [x, y] of [
      [0, 0],
      [width / 2, height / 2],
      [width, height],
    ]) {
      const frame = pondFrame(x, y, width, height);
      const start = bed(x, y);
      for (const v of [
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0.5 },
      ]) {
        const local = toPlane(frame, v);
        const end = bed(x + v.x * 0.001, y + v.y * 0.001);
        assert.ok(Math.abs((end[0] - start[0]) * 1000 - local.x) < 0.00001);
        assert.ok(Math.abs((end[1] - start[1]) * 1000 - local.y) < 0.00001);
      }
    }
  }
});
test("far pads are smaller and flatter than nearby pads", () => {
  const near = pondFrame(500, 800, 1000, 800);
  const far = pondFrame(500, 0, 1000, 800);
  assert.ok(far.scale < near.scale);
  assert.ok(far.depth / far.scale < near.depth / near.scale);
  assert.equal(far.shear, 0);
});
