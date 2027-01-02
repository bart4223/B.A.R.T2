import { test } from "node:test";
import assert from "node:assert/strict";
import { FOOT_IN, FOOT_OUT, createRobot, drive, moveJoint, isBusy, lift, tick, tickArm, tickRobot, turn, type Robot } from "../src/core/robot.ts";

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

test("turning stops exactly at every right angle and pauses there", () => {
  for (const direction of [1, -1] as const) {
    const robot = createRobot();
    turn(robot, direction);
    settle(robot);
    const stops: number[] = [];
    for (let i = 0; i < 1000 && stops.length < 5; i++) {
      const before = robot.heading;
      turn(robot, direction);
      if (robot.rest > 0 && robot.heading !== before) stops.push(Math.round((robot.heading * 180) / Math.PI));
      tick(robot);
    }
    assert.deepEqual(stops, direction === 1 ? [180, 270, 0, 90, 180] : [0, 270, 180, 90, 0]);
  }
});

test("a joint stops exactly at a right angle and pauses there", () => {
  const robot = createRobot();
  for (let i = 0; i < 31; i++) moveJoint(robot, 0, 1);
  assert.ok(Math.abs(robot.joints[0] - 1.55) < 1e-9);
  moveJoint(robot, 0, 1);
  assert.equal(robot.joints[0], Math.PI / 2);
  moveJoint(robot, 0, 1);
  assert.equal(robot.joints[0], Math.PI / 2, "resting");
  settle(robot);
  for (let i = 0; i < 20; i++) tick(robot);
  moveJoint(robot, 0, 1);
  assert.ok(robot.joints[0] > Math.PI / 2);
});

test("the arm and the robot have their own timers", () => {
  const robot = createRobot();
  moveJoint(robot, 0, 1);
  robot.homing = true;
  for (let i = 0; i < 100; i++) tickRobot(robot);
  assert.notEqual(robot.joints[0], createRobot().joints[0]); // the robot timer leaves the arm alone
  for (let i = 0; i < 100; i++) tickArm(robot);
  assert.equal(robot.joints[0], createRobot().joints[0]);
});
