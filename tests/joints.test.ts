import { test } from "node:test";
import assert from "node:assert/strict";
import { START, STEP_JOINT, atTarget, isAllowed, normalize, stepJoint, stepTowards } from "../src/core/joints.ts";

// Faehrt zurueck und prueft jede Zwischenstellung
function reset(angles: number[]): void {
  let current = angles;
  for (let tick = 0; tick < 200 && !atTarget(current); tick++) {
    current = stepTowards(current);
    current.forEach((a, i) => assert.ok(isAllowed(i, a), `Gelenk ${i + 1} gesperrt bei ${a}`));
  }
  assert.ok(atTarget(current), "Grundstellung nicht erreicht");
}

test("Gelenk 4 faehrt nicht durch den Sperrbereich", () => {
  // von 3.6 aus waere der kuerzeste Weg nach PI/2 der durch 3.53 ... 2.75
  let angles = [0, 0, 0, 3.6, 0];
  angles = stepTowards(angles);
  assert.ok(angles[3] > 3.6, "muss andersherum drehen");
  reset([0, 0, 0, 3.6, 0]);
});

test("Rueckfahrt aus allen erlaubten Stellungen", () => {
  for (let index = 0; index < 5; index++) {
    for (let angle = 0; angle < 2 * Math.PI; angle += 0.01) {
      if (!isAllowed(index, angle)) continue;
      const angles = [...START];
      angles[index] = angle;
      reset(angles);
    }
  }
});

test("Handschritte halten an den Grenzen", () => {
  for (const index of [1, 2, 3]) {
    for (const direction of [1, -1] as const) {
      let angle = START[index];
      for (let n = 0; n < 200; n++) angle = stepJoint(index, angle, direction);
      assert.ok(isAllowed(index, angle));
      assert.equal(stepJoint(index, angle, direction), angle);
      assert.ok(!isAllowed(index, normalize(angle + direction * STEP_JOINT)));
    }
  }
});
