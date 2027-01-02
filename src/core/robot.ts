// State of the free-standing robot: position, rotation foot and arm
import { HOME, atTarget, eta, lineA, normalize, stepJoint, stepTowards } from "./joints.ts";
import { PUT_DISTANCE, above, grip, underRobot, world, type Spot } from "./ball.ts";
import type { Box } from "./collision.ts";
import { plan } from "./planner.ts";
import type { Base } from "./kinematics.ts";
import { multiply, rotation, translation, type Mat4 } from "./math.ts";
import type { Override } from "./scene.ts";

export const TICK_MS = 30;
export const STEP_TRANSLATION = 2;
export const STEP_ROTATION = 0.05;
export const FOOT_IN = 4;
export const FOOT_OUT = 20;

export interface Robot {
  x: number;
  y: number;
  heading: number; // radians, PI/2 = +Y
  foot: number; // length of the foot leg, FOOT_IN ... FOOT_OUT
  footMotion: "extending" | "retracting" | null;
  joints: number[];
  homing: boolean;
  ball: Spot; // where the ball lies, ignored while it is carried
  carrying: boolean;
  // way of the arm while it grips: the ball changes hands at pose number gripAt
  task: { action: "take" | "put"; path: number[][]; next: number; gripAt: number; spot: Spot } | null;
  avoid: boolean; // move the arm around the robot and the ball
  chassis: Box[];
}

export function createRobot(chassis: Box[] = [], avoid = false): Robot {
  return { x: 0, y: 0, heading: Math.PI / 2, foot: FOOT_IN, footMotion: null, joints: [...HOME], homing: false,
    ball: { x: 55, y: 40 }, carrying: false, task: null, avoid, chassis };
}

export function isBusy(robot: Robot): boolean {
  return robot.footMotion !== null || robot.homing || robot.task !== null;
}

// Driving needs the foot retracted. If it is out, the first command retracts it.
export function drive(robot: Robot, direction: 1 | -1): void {
  if (isBusy(robot)) return;
  if (robot.foot > FOOT_IN) {
    robot.footMotion = "retracting";
    return;
  }
  robot.x += direction * STEP_TRANSLATION * Math.cos(robot.heading);
  robot.y += direction * STEP_TRANSLATION * Math.sin(robot.heading);
}

// Turning needs the robot standing on its foot. 1 = left, -1 = right.
export function turn(robot: Robot, direction: 1 | -1): void {
  if (isBusy(robot)) return;
  if (robot.foot < FOOT_OUT) {
    robot.footMotion = "extending";
    return;
  }
  robot.heading = normalize(robot.heading + direction * STEP_ROTATION);
}

export function moveJoint(robot: Robot, index: number, direction: 1 | -1): void {
  if (isBusy(robot)) return;
  robot.joints[index] = stepJoint(index, robot.joints[index], direction);
}

// Back to the home position. Returns why that is not possible.
export function home(robot: Robot): string | null {
  if (isBusy(robot) || atTarget(robot.joints)) return null;
  if (!robot.avoid) {
    robot.homing = true;
    return null;
  }
  const around = world(robot.chassis, base(robot), robot.carrying ? null : robot.ball, robot.carrying);
  const path = plan(robot.joints, HOME, around, []);
  if (!path) return "No free way for the arm";
  robot.task = { action: robot.carrying ? "take" : "put", path, next: 0, gripAt: -1, spot: robot.ball };
  return null;
}

export function base(robot: Robot): Base {
  return { x: robot.x, y: robot.y, heading: robot.heading, lift: lift(robot) };
}

// Sends the arm to a spot, lets the ball change hands there and brings the arm back
function reachFor(robot: Robot, action: "take" | "put", spot: Spot): string | null {
  const target = grip(spot, base(robot));
  if (!target) return action === "take" ? "The ball is out of reach" : "The arm cannot reach the floor here";
  let there = [target];
  let back = [[...HOME]];
  if (robot.avoid) {
    // on the way there the ball lies on the floor (take) or hangs at the tool (put),
    // on the way back it is the other way round
    const take = action === "take";
    const detours = above(spot, base(robot));
    const way = plan(robot.joints, target, world(robot.chassis, base(robot), take ? spot : null, !take), detours);
    const home = plan(target, HOME, world(robot.chassis, base(robot), take ? null : spot, take), detours);
    if (!way || !home) return "The arm would hit the robot there, turn or drive a little";
    there = way;
    back = home;
  }
  robot.task = { action, path: [...there, ...back], next: 0, gripAt: there.length - 1, spot };
  return null;
}

// Moves the arm to the ball and picks it up. Returns why that is not possible.
export function take(robot: Robot): string | null {
  if (isBusy(robot)) return "B.A.R.T is still moving";
  if (robot.carrying) return "B.A.R.T already carries the ball";
  if (underRobot(robot.ball, base(robot))) return "The ball is under the robot";
  return reachFor(robot, "take", robot.ball);
}

// Puts the carried ball on the floor in front of the robot
export function putDown(robot: Robot): string | null {
  if (isBusy(robot)) return "B.A.R.T is still moving";
  if (!robot.carrying) return "B.A.R.T carries no ball";
  return reachFor(robot, "put", {
    x: robot.x + PUT_DISTANCE * Math.cos(robot.heading),
    y: robot.y + PUT_DISTANCE * Math.sin(robot.heading),
  });
}

// Advances the automatic movements by one timer tick
export function tick(robot: Robot): void {
  if (robot.footMotion === "extending") {
    robot.foot++;
    if (robot.foot >= FOOT_OUT) robot.footMotion = null;
  } else if (robot.footMotion === "retracting") {
    robot.foot--;
    if (robot.foot <= FOOT_IN) robot.footMotion = null;
  }
  const task = robot.task;
  if (task) {
    const pose = task.path[task.next];
    robot.joints = stepTowards(robot.joints, pose);
    if (atTarget(robot.joints, pose)) {
      if (task.next === task.gripAt) {
        robot.carrying = task.action === "take";
        robot.ball = task.spot;
      }
      if (++task.next === task.path.length) robot.task = null;
    }
  } else if (robot.homing) {
    robot.joints = stepTowards(robot.joints);
    robot.homing = !atTarget(robot.joints);
  }
}

// How far the foot lifts the robot off the ground
export function lift(robot: Robot): number {
  return Math.max(0, robot.foot - 11);
}

export function placement(robot: Robot): Mat4 {
  return multiply(translation(robot.x, robot.y, lift(robot)), rotation([0, 0, 1], robot.heading - Math.PI / 2));
}

// Values for the named nodes in bart.iv
export function pose(robot: Robot): Record<string, Override> {
  const joint = (i: number): Override => ({ rotation: [0, 0, 1, robot.joints[i]] });
  const length = lineA(robot.joints[2]);
  return {
    Gelenk_Theta1: joint(0),
    Gelenk_Theta2: joint(1),
    Gelenk_Theta3: joint(2),
    Gelenk_Theta4: joint(3),
    Gelenk_Theta5: joint(4),
    Arm1_Rot: { rotation: [0, -1, 0, eta(robot.joints[2])] },
    Arm2_Trans: { translation: [0, 0, -length / 2 - 12] },
    Arm2_Length: { depth: [length] },
    Fuss_Trans: { translation: [0, -robot.foot - 2, 0] },
    Fussbein: { height: [robot.foot] },
    Fussbein_Trans: { translation: [0, -(robot.foot / 2 + 2), 0] },
  };
}
