import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { grip, underRobot, world, REACH_MAX, REACH_MIN } from "../src/core/ball.ts";
import { armPoints, chassisBoxes, collides } from "../src/core/collision.ts";
import { parseIv } from "../src/core/iv.ts";
import { HOME, atTarget, stepTowards } from "../src/core/joints.ts";
import { toolPosition } from "../src/core/kinematics.ts";
import { base, createRobot, isBusy, putDown, take, tick, type Robot } from "../src/core/robot.ts";
import { isFree } from "../src/core/planner.ts";

const chassis = chassisBoxes(parseIv(readFileSync(new URL("../resources/bart.iv", import.meta.url), "utf8")));

// Runs the movement and reports whether the arm touched something on the way
function touches(robot: Robot): boolean {
  let hit = false;
  for (let i = 0; i < 2000 && isBusy(robot); i++) {
    tick(robot);
    hit ||= collides(robot.joints, world(robot.chassis, base(robot), robot.carrying ? null : robot.ball, robot.carrying));
  }
  return hit;
}

// All spots the arm can grip, on a grid
const spots: { x: number; y: number }[] = [];
for (let x = -REACH_MAX; x <= REACH_MAX; x += 9) {
  for (let y = -REACH_MAX; y <= REACH_MAX; y += 9) {
    const robot = createRobot();
    const r = Math.hypot(x, y);
    if (r >= REACH_MIN && r <= REACH_MAX && !underRobot({ x, y }, base(robot)) && grip({ x, y }, base(robot))) spots.push({ x, y });
  }
}

test("the home position touches nothing, the floor does", () => {
  const free = world(chassis, base(createRobot()), null, false);
  assert.equal(collides(HOME, free), false);
  assert.equal(collides([0, 1.5, 0, Math.PI / 2, 0], free), true);
});

test("the arm model ends at the tool point", () => {
  const joints = [1, 0.5, 5.9, 1.2, 0];
  assert.deepEqual(armPoints(joints).tool, toolPosition(joints, { x: 0, y: 0, heading: Math.PI / 2, lift: 0 }));
});

test("the planned way is driven without touching anything", () => {
  let direct = 0;
  let refused = 0;
  let blocked = 0; // the grip pose itself would go through the robot
  for (const spot of spots) {
    const plain = createRobot(chassis);
    plain.ball = spot;
    take(plain);
    if (touches(plain)) direct++;

    const target = grip(spot, base(plain))!;
    if (collides(target, world(chassis, base(plain), spot, false))) blocked++;

    const careful = createRobot(chassis, true);
    careful.ball = spot;
    if (take(careful)) {
      refused++;
      continue;
    }
    assert.equal(touches(careful), false, `take at ${spot.x} / ${spot.y}`);
    assert.equal(careful.carrying, true);
    assert.ok(atTarget(careful.joints));
    assert.equal(putDown(careful), null);
    assert.equal(touches(careful), false, `put down after ${spot.x} / ${spot.y}`);
    assert.equal(careful.carrying, false);
  }
  console.log(`spots ${spots.length}, direct way touches ${direct}, no free way ${refused}, blocked ${blocked}`);
  assert.ok(refused <= blocked + 5);
});

test("isFree follows the real movement", () => {
  const free = world(chassis, base(createRobot()), null, false);
  const low = [0, 1.5, 0, Math.PI / 2, 0];
  assert.equal(isFree(HOME, low, free), false);
  assert.deepEqual(stepTowards(HOME, HOME), [...HOME]);
});
