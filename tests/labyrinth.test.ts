import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ROBOT_RADIUS, blocked, depth, obstacles } from "../src/core/labyrinth.ts";
import { createRobot, drive, enter, putDown, take, tick, isBusy } from "../src/core/robot.ts";
import { grip } from "../src/core/ball.ts";
import { base } from "../src/core/robot.ts";

const dir = "resources/laby";
const names = readdirSync(dir);
const load = (name: string) => obstacles(readFileSync(`${dir}/${name}`, "utf8"));

test("all 22 labyrinths load with walls of finite size", () => {
  assert.equal(names.length, 22);
  for (const name of names) {
    const walls = load(name);
    assert.ok(walls.length > 0, name);
    for (const wall of walls) assert.ok([wall.x, wall.y, wall.height].every(Number.isFinite), name);
  }
});

test("laby1: the outer walls and the gap on the right", () => {
  const walls = load("laby1.iv");
  assert.ok(blocked(0, 495, 1, walls));
  assert.ok(!blocked(495, -200, 75, walls));
});

test("a rotated wall is tested in its own direction", () => {
  const wall = { kind: "box", x: 0, y: 0, halfX: 100, halfY: 5, angle: Math.PI / 4, height: 100 } as const;
  assert.ok(depth(50, 50, 1, wall) > 0);
  assert.ok(depth(50, -50, 1, wall) < 0);
});

test("the robot stops in front of a wall and can drive back", () => {
  const robot = createRobot([], false, load("laby1.iv"));
  for (let i = 0; i < 500; i++) drive(robot, 1);
  assert.ok(robot.y <= 490 - ROBOT_RADIUS && robot.y > 490 - ROBOT_RADIUS - 2, String(robot.y));
  const stopped = robot.y;
  drive(robot, -1);
  assert.ok(robot.y < stopped);
});

test("every labyrinth starts free, with the ball in reach and no wall on it", () => {
  for (const name of names) {
    const robot = enter(load(name));
    assert.ok(!blocked(robot.x, robot.y, ROBOT_RADIUS, robot.walls), `${name} start`);
    assert.ok(!blocked(robot.ball.x, robot.ball.y, 5, robot.walls), `${name} ball`);
    assert.ok(grip(robot.ball, base(robot)), `${name} reach`);
    assert.equal(take(robot), null, name);
    for (let i = 0; i < 500 && isBusy(robot); i++) tick(robot);
    assert.ok(robot.carrying, name);
  }
});

test("the ball is not put down into a wall", () => {
  const robot = createRobot([], false, load("laby1.iv"));
  robot.carrying = true;
  robot.y = 415;
  assert.equal(putDown(robot), "There is a wall in front");
});
