import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EXAMPLES, type Example } from "../src/core/examples.ts";
import { ROBOT_RADIUS, deepest, obstacles } from "../src/core/labyrinth.ts";
import { createRobot, startSearch, tick } from "../src/core/robot.ts";
import { normalise, outlines, reach, type Side } from "../src/core/search.ts";

const load = (name: string) => obstacles(readFileSync(new URL(`../resources/laby/${name}.iv`, import.meta.url), "utf8"));

function run(example: Example, side?: () => Side, ticks = 60000) {
  const robot = createRobot([], false, load(example.labyrinth));
  Object.assign(robot, { x: example.start.x, y: example.start.y, heading: example.heading, target: example.target });
  assert.equal(deepest(robot.x, robot.y, ROBOT_RADIUS, robot.walls), 0, "start is free");
  assert.equal(deepest(example.target.x, example.target.y, 5, robot.walls), 0, "target is free");
  assert.equal(startSearch(robot, example.algorithm, side), null);
  let overlap = 0;
  let count = 0;
  for (; robot.search && count < ticks; count++) {
    tick(robot);
    overlap = Math.max(overlap, deepest(robot.x, robot.y, ROBOT_RADIUS, robot.walls));
  }
  return { robot, overlap, count };
}

const sequence = (seed: number) => (): Side => ((seed = (seed * 48271) % 2147483647) % 2 ? 1 : -1);

for (const example of EXAMPLES) {
  const sides: [string, (() => Side) | undefined][] =
    example.algorithm === "bug" || example.algorithm === "corner"
      ? [["right", () => 1], ["left", () => -1], ["random", sequence(7)], ["random 2", sequence(1234)]]
      : [["", undefined]];
  for (const [label, side] of sides)
    test(`${example.name} ${label}`, () => {
      const { robot, overlap } = run(example, side);
      assert.ok(overlap < 0.2, `reaches ${overlap} into a wall`);
      if (example.outcome === "loop") assert.ok(robot.search, robot.message ?? "");
      else assert.equal(robot.message, "Target reached", `at ${robot.x.toFixed(0)}/${robot.y.toFixed(0)}`);
    });
}

test("normalise keeps angles in [-PI, PI)", () => {
  assert.equal(normalise(Math.PI), -Math.PI);
  assert.ok(Math.abs(normalise(5 * Math.PI / 2) - Math.PI / 2) < 1e-9);
});

test("reach finds the grown outline", () => {
  const polygons = outlines([{ kind: "box", x: 200, y: 0, halfX: 10, halfY: 50, angle: 0, height: 10 }], 75);
  assert.ok(Math.abs(reach(polygons, { x: 0, y: 0 }, 0) - 115) < 1e-9);
  assert.equal(reach(polygons, { x: 0, y: 0 }, Math.PI), Infinity);
  assert.equal(reach(polygons, { x: 115, y: 0 }, Math.PI / 2), Infinity); // along the edge
});
