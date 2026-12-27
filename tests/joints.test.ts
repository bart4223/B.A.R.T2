import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME, STEP_JOINT, atTarget, isAllowed, normalize, stepJoint, stepTowards } from "../src/core/joints.ts";

// Drives back home and checks every position on the way
function goHome(angles: number[]): void {
  let current = angles;
  for (let tick = 0; tick < 200 && !atTarget(current); tick++) {
    current = stepTowards(current);
    current.forEach((a, i) => assert.ok(isAllowed(i, a), `joint ${i + 1} blocked at ${a}`));
  }
  assert.ok(atTarget(current), "home position not reached");
}

test("joint 4 does not turn through its blocked range", () => {
  // from 3.6 the shortest way to PI/2 would lead through 3.53 ... 2.75
  const next = stepTowards([0, 0, 0, 3.6, 0]);
  assert.ok(next[3] > 3.6, "has to turn the other way");
  goHome([0, 0, 0, 3.6, 0]);
});

test("way home from every allowed position", () => {
  for (let index = 0; index < 5; index++) {
    for (let angle = 0; angle < 2 * Math.PI; angle += 0.01) {
      if (!isAllowed(index, angle)) continue;
      const angles = [...HOME];
      angles[index] = angle;
      goHome(angles);
    }
  }
});

test("manual steps stop at the limits", () => {
  for (const index of [1, 2, 3]) {
    for (const direction of [1, -1] as const) {
      let angle = HOME[index];
      for (let n = 0; n < 200; n++) angle = stepJoint(index, angle, direction);
      assert.ok(isAllowed(index, angle));
      assert.equal(stepJoint(index, angle, direction), angle);
      assert.ok(!isAllowed(index, normalize(angle + direction * STEP_JOINT)));
    }
  }
});
