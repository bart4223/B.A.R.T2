import { test } from "node:test";
import assert from "node:assert/strict";
import { FOOT_IN, FOOT_OUT, createRobot, drive, isBusy, lift, tick, turn, type Robot } from "../src/core/robot.ts";

function settle(robot: Robot): void {
  for (let i = 0; i < 100 && isBusy(robot); i++) tick(robot);
}

test("driving follows the heading", () => {
  const robot = createRobot();
  drive(robot, 1);
  assert.ok(Math.abs(robot.x) < 1e-9);
  assert.equal(robot.y, 2);
});

test("turning extends the foot first", () => {
  const robot = createRobot();
  turn(robot, 1);
  assert.equal(robot.heading, Math.PI / 2);
  settle(robot);
  assert.equal(robot.foot, FOOT_OUT);
  assert.equal(lift(robot), 9);
  turn(robot, 1);
  assert.ok(robot.heading > Math.PI / 2);
});

test("driving retracts the foot first", () => {
  const robot = createRobot();
  turn(robot, -1);
  settle(robot);
  drive(robot, 1);
  assert.equal(robot.y, 0);
  settle(robot);
  assert.equal(robot.foot, FOOT_IN);
  drive(robot, 1);
  assert.equal(robot.y, 2);
});
