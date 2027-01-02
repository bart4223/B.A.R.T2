// State of the free-standing robot: position, rotation foot and arm
import { HOME, atTarget, eta, lineA, normalize, stepJoint, stepTowards } from "./joints.ts";
import { PUT_DISTANCE, grip, underRobot, type Spot } from "./ball.ts";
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
  task: { action: "take" | "put"; joints: number[]; spot: Spot } | null;
}

export function createRobot(): Robot {
  return { x: 0, y: 0, heading: Math.PI / 2, foot: FOOT_IN, footMotion: null, joints: [...HOME], homing: false,
    ball: { x: 55, y: 40 }, carrying: false, task: null };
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

export function home(robot: Robot): void {
  if (!isBusy(robot) && !atTarget(robot.joints)) robot.homing = true;
}

export function base(robot: Robot): Base {
  return { x: robot.x, y: robot.y, heading: robot.heading, lift: lift(robot) };
}

// Moves the arm to the ball and picks it up. Returns why that is not possible.
export function take(robot: Robot): string | null {
  if (isBusy(robot)) return "B.A.R.T is still moving";
  if (robot.carrying) return "B.A.R.T already carries the ball";
  if (underRobot(robot.ball, base(robot))) return "The ball is under the robot";
  const joints = grip(robot.ball, base(robot));
  if (!joints) return "The ball is out of reach";
  robot.task = { action: "take", joints, spot: robot.ball };
  return null;
}

// Puts the carried ball on the floor in front of the robot
export function putDown(robot: Robot): string | null {
  if (isBusy(robot)) return "B.A.R.T is still moving";
  if (!robot.carrying) return "B.A.R.T carries no ball";
  const spot = {
    x: robot.x + PUT_DISTANCE * Math.cos(robot.heading),
    y: robot.y + PUT_DISTANCE * Math.sin(robot.heading),
  };
  const joints = grip(spot, base(robot));
  if (!joints) return "The arm cannot reach the floor here";
  robot.task = { action: "put", joints, spot };
  return null;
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
  if (robot.task) {
    const { action, joints, spot } = robot.task;
    robot.joints = stepTowards(robot.joints, joints);
    if (atTarget(robot.joints, joints)) {
      robot.carrying = action === "take";
      robot.ball = spot;
      robot.task = null;
      robot.homing = true; // back to the home position, as in the original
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
