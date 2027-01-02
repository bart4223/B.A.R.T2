import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseIv } from "../src/core/iv.ts";
import { flatten } from "../src/core/scene.ts";
import { grip, REACH_MAX, REACH_MIN } from "../src/core/ball.ts";
import { isAllowed, HOME } from "../src/core/joints.ts";
import { solve, toolPosition } from "../src/core/kinematics.ts";
import type { Mat4 } from "../src/core/math.ts";
import { base, createRobot, isBusy, placement, pose, putDown, take, tick, type Robot } from "../src/core/robot.ts";

const bart = parseIv(readFileSync(new URL("../resources/bart.iv", import.meta.url), "utf8"));

function modelTool(robot: Robot): number[] {
  const marks: Record<string, Mat4> = {};
  flatten(bart, pose(robot), placement(robot), marks);
  return marks.TOOL_SYSTEM.slice(12, 15);
}

const close = (a: readonly number[], b: readonly number[], limit: number): void =>
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < limit, `${a} is not ${b}`));

function settle(robot: Robot): void {
  for (let i = 0; i < 1000 && isBusy(robot); i++) tick(robot);
}

test("forward kinematics agrees with the model", () => {
  const robot = createRobot();
  for (let n = 0; n < 200; n++) {
    robot.joints = HOME.map((_, i) => {
      let angle = (n * (i + 1) * 0.7) % (2 * Math.PI);
      while (!isAllowed(i, angle)) angle = (angle + 0.37) % (2 * Math.PI);
      return angle;
    });
    robot.heading = (n * 0.3) % (2 * Math.PI);
    robot.x = n;
    robot.foot = n % 2 ? 20 : 4;
    // the model carries the tool disc half a unit below the calculated point
    close(toolPosition(robot.joints, base(robot)), modelTool(robot), 1.6);
  }
});

test("inverse kinematics leads back to the point", () => {
  const robot = createRobot();
  for (let angle = 0; angle < 6.2; angle += 0.4) {
    for (let r = REACH_MIN; r <= REACH_MAX; r += 5) {
      const point: [number, number, number] = [r * Math.cos(angle), r * Math.sin(angle), 10];
      const joints = solve(point, base(robot));
      assert.ok(joints, `no solution at ${r}`);
      close(toolPosition(joints, base(robot)), point, 1e-6);
    }
  }
  assert.equal(solve([200, 0, 10], base(robot)), null);
});

test("take the ball, then put it down in front of the robot", () => {
  const robot = createRobot();
  assert.equal(take(robot), null);
  settle(robot);
  assert.equal(robot.carrying, true);
  assert.deepEqual(robot.joints, HOME);
  assert.equal(take(robot), "B.A.R.T already carries the ball");
  assert.equal(putDown(robot), null);
  settle(robot);
  assert.equal(robot.carrying, false);
  assert.ok(Math.abs(robot.ball.x) < 1e-9);
  assert.ok(Math.abs(robot.ball.y - 75) < 1e-9);
});

test("a ball that is too far or under the robot is refused", () => {
  const robot = createRobot();
  robot.ball = { x: 200, y: 0 };
  assert.equal(take(robot), "The ball is out of reach");
  robot.ball = { x: 0, y: 40 };
  assert.equal(take(robot), "The ball is under the robot");
  assert.equal(grip(robot.ball, base(robot)), null);
  assert.equal(robot.task, null);
});

test("the grip works while the robot stands on its foot", () => {
  const robot = createRobot();
  robot.foot = 20;
  const joints = grip(robot.ball, base(robot));
  assert.ok(joints);
  close(toolPosition(joints, base(robot)), [robot.ball.x, robot.ball.y, 10], 1e-6);
});
