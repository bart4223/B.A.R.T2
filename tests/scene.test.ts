import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseIv } from "../src/core/iv.ts";
import { flatten } from "../src/core/scene.ts";
import { createRobot, pose } from "../src/core/robot.ts";

const bart = parseIv(readFileSync(new URL("../resources/bart.iv", import.meta.url), "utf8"));

test("bart.iv is read completely, including DEF/USE", () => {
  const shapes = flatten(bart);
  assert.equal(shapes.filter((s) => s.kind === "text").length, 1);
  // each pair of wheels is defined once and used twice
  assert.equal(shapes.filter((s) => s.kind === "cylinder" && s.radius === 22).length, 2);
  assert.equal(shapes.filter((s) => s.kind === "cylinder" && s.radius === 15).length, 2);
});

test("the home pose matches the values stored in bart.iv", () => {
  const stored = flatten(bart);
  const posed = flatten(bart, pose(createRobot()));
  assert.equal(posed.length, stored.length);
  posed.forEach((shape, i) =>
    shape.matrix.forEach((v, n) => assert.ok(Math.abs(v - stored[i].matrix[n]) < 1.2, `shape ${i} differs`)),
  );
});

test("the big wheels stand on the floor", () => {
  const wheels = flatten(bart).filter((s) => s.kind === "cylinder" && s.radius === 22);
  wheels.forEach((w) => assert.ok(Math.abs(w.matrix[14] - 22) < 0.01));
});
