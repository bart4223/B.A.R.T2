// State of the robot: position, rotation foot, arm and the labyrinth around it
import { HOME, STEP_JOINT, atTarget, eta, lineA, snapStep, stepJoint, stepTowards } from "./joints.ts";
import { BALL_RADIUS, PUT_DISTANCE, above, grip, underRobot, world, type Spot } from "./ball.ts";
import type { Box } from "./collision.ts";
import { ROBOT_RADIUS, blocked, deepest, type Obstacle } from "./labyrinth.ts";
import { plan } from "./planner.ts";
import { TARGET_DISTANCE, search, type Algorithm, type Move, type Point, type Side } from "./search.ts";
import type { Base } from "./kinematics.ts";
import { multiply, rotation, translation, type Mat4 } from "./math.ts";
import type { Override } from "./scene.ts";

export const TICK_MS = 30;
export const STEP_TRANSLATION = 2;
export const STEP_ROTATION = 0.05;
export const FOOT_IN = 4;
export const FOOT_OUT = 20;
export const REST_TICKS = 17; // turning and joints pause about half a second at 0, 90, 180 and 270 degrees

export interface Robot {
  x: number;
  y: number;
  heading: number; // radians, PI/2 = +Y
  foot: number; // length of the foot leg, FOOT_IN ... FOOT_OUT
  footMotion: "extending" | "retracting" | null;
  rest: number; // ticks left of the pause after turning onto a right angle by hand
  armRest: number; // the same for a joint
  joints: number[];
  homing: boolean;
  ball: Spot; // where the ball lies, ignored while it is carried
  carrying: boolean;
  // way of the arm while it grips: the ball changes hands at pose number gripAt
  task: { action: "take" | "put"; path: number[][]; next: number; gripAt: number; spot: Spot } | null;
  speed: number; // factor on driving, turning and the foot: their timer runs this much faster
  armSpeed: number; // the same for the joints and the arm
  avoid: boolean; // move the arm around the robot and the ball
  chassis: Box[];
  walls: Obstacle[]; // the loaded labyrinth, empty without one
  target: Point; // where the searches have to get to
  search: Search | null;
  message: string | null; // how the last search ended
}

export interface Search {
  algorithm: Algorithm;
  moves: Generator<Move, string>;
  move: Move | null; // the movement under way
}

export function createRobot(chassis: Box[] = [], avoid = false, walls: Obstacle[] = []): Robot {
  return { x: 0, y: 0, heading: Math.PI / 2, foot: FOOT_IN, footMotion: null, rest: 0, armRest: 0, joints: [...HOME], homing: false,
    ball: { x: 55, y: 40 }, carrying: false, task: null, speed: 1, armSpeed: 1, avoid, chassis, walls,
    target: { x: 0, y: 600 }, search: null, message: null };
}

// A new robot in a labyrinth: as near to the middle as it fits, the ball on a free spot beside it
export function enter(walls: Obstacle[], chassis: Box[] = [], avoid = false): Robot {
  const robot = createRobot(chassis, avoid, walls);
  const ring = (radius: number, from: Spot): Spot[] =>
    Array.from({ length: radius ? 36 : 1 }, (_, i) => ({
      x: from.x + radius * Math.cos((i * Math.PI) / 18),
      y: from.y + radius * Math.sin((i * Math.PI) / 18),
    }));
  const near = (from: Spot, radii: number[], free: (spot: Spot) => boolean): Spot | undefined =>
    radii.flatMap((radius) => ring(radius, from)).find(free);
  const start = near({ x: 0, y: 0 }, Array.from({ length: 50 }, (_, i) => i * 10),
    (spot) => !blocked(spot.x, spot.y, ROBOT_RADIUS, walls));
  if (start) Object.assign(robot, { x: start.x, y: start.y });
  const fits = (spot: Spot): boolean =>
    !underRobot(spot, base(robot)) && !blocked(spot.x, spot.y, BALL_RADIUS + 2, walls) && grip(spot, base(robot)) !== null;
  const usual = { x: robot.x + robot.ball.x, y: robot.y + robot.ball.y };
  robot.ball = fits(usual) ? usual : near(robot, [68, 60, 75], fits) ?? usual;
  return robot;
}

export function isBusy(robot: Robot): boolean {
  return robot.footMotion !== null || robot.homing || robot.task !== null || robot.search !== null;
}

// Driving needs the foot retracted. If it is out, the first command retracts it.
export function drive(robot: Robot, direction: 1 | -1): void {
  if (isBusy(robot)) return;
  if (robot.foot > FOOT_IN) {
    robot.footMotion = "retracting";
    return;
  }
  const x = robot.x + direction * STEP_TRANSLATION * Math.cos(robot.heading);
  const y = robot.y + direction * STEP_TRANSLATION * Math.sin(robot.heading);
  // as in the original the robot is a circle; if it already overlaps a wall it may only move out
  const inside = deepest(x, y, ROBOT_RADIUS, robot.walls);
  if (inside > 0 && inside >= deepest(robot.x, robot.y, ROBOT_RADIUS, robot.walls)) return;
  robot.x = x;
  robot.y = y;
}

// Turning needs the robot standing on its foot. 1 = left, -1 = right.
export function turn(robot: Robot, direction: 1 | -1): void {
  if (isBusy(robot)) return;
  if (robot.foot < FOOT_OUT) {
    robot.footMotion = "extending";
    return;
  }
  if (robot.rest > 0) return;
  const step = snapStep(robot.heading, direction, STEP_ROTATION);
  robot.heading = step.angle;
  if (step.onMark) robot.rest = Math.round(REST_TICKS * robot.speed); // the pause does not get shorter
}

export function moveJoint(robot: Robot, index: number, direction: 1 | -1): void {
  if (isBusy(robot) || robot.armRest > 0) return;
  const angle = stepJoint(index, robot.joints[index], direction);
  // at a limit nothing moves and there is nothing to pause for
  if (angle !== robot.joints[index] && snapStep(robot.joints[index], direction, STEP_JOINT).onMark) robot.armRest = Math.round(REST_TICKS * robot.armSpeed); // the pause does not get shorter
  robot.joints[index] = angle;
}

// Back to the home position. Returns why that is not possible.
export function home(robot: Robot): string | null {
  if (isBusy(robot) || atTarget(robot.joints)) return null;
  if (!robot.avoid) {
    robot.homing = true;
    return null;
  }
  const around = world(robot.chassis, base(robot), robot.carrying ? null : robot.ball, robot.carrying, robot.walls);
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
    const way = plan(robot.joints, target, world(robot.chassis, base(robot), take ? spot : null, !take, robot.walls), detours);
    const home = plan(target, HOME, world(robot.chassis, base(robot), take ? null : spot, take, robot.walls), detours);
    if (!way || !home) return "The arm would hit something there, turn or drive a little";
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
  const spot = {
    x: robot.x + PUT_DISTANCE * Math.cos(robot.heading),
    y: robot.y + PUT_DISTANCE * Math.sin(robot.heading),
  };
  if (blocked(spot.x, spot.y, BALL_RADIUS, robot.walls)) return "There is a wall in front";
  return reachFor(robot, "put", spot);
}

// Starts one of the searches from where the robot stands, the arm goes home first
export function startSearch(robot: Robot, algorithm: Algorithm, side?: () => Side): string | null {
  if (isBusy(robot)) return "B.A.R.T is still moving";
  if (Math.hypot(robot.target.x - robot.x, robot.target.y - robot.y) < TARGET_DISTANCE) return "B.A.R.T is already at the target";
  const refused = home(robot);
  if (refused) return refused;
  const { walls, x, y, heading, target } = robot;
  robot.rest = 0;
  robot.message = null;
  robot.search = { algorithm, moves: search(algorithm, { walls, x, y, heading, target: { ...target }, side }), move: null };
  return null;
}

export function stopSearch(robot: Robot): void {
  robot.search = null;
}

function end(robot: Robot, message: string): void {
  robot.search = null;
  robot.message = message;
}

// One step of the running search: turning needs the foot out, driving needs it in
function advance(robot: Robot, running: Search): void {
  if (!running.move) {
    const next = running.moves.next();
    if (next.done) return end(robot, next.value);
    running.move = next.value;
  }
  const move = running.move;
  if ("turn" in move) {
    if (robot.foot < FOOT_OUT) {
      robot.footMotion = "extending";
      return;
    }
    const step = Math.sign(move.turn) * Math.min(STEP_ROTATION, Math.abs(move.turn));
    robot.heading += step;
    move.turn -= step;
    if (move.turn === 0) running.move = null;
    return;
  }
  if (robot.foot > FOOT_IN) {
    robot.footMotion = "retracting";
    return;
  }
  const left = Math.hypot(move.to.x - robot.x, move.to.y - robot.y);
  if (left <= STEP_TRANSLATION) {
    robot.x = move.to.x;
    robot.y = move.to.y;
    robot.heading = move.heading; // no rounding errors add up
    running.move = null;
  } else {
    robot.x += (STEP_TRANSLATION * (move.to.x - robot.x)) / left;
    robot.y += (STEP_TRANSLATION * (move.to.y - robot.y)) / left;
  }
  if (Math.hypot(robot.target.x - robot.x, robot.target.y - robot.y) < TARGET_DISTANCE) end(robot, "Target reached");
}

// Advances all automatic movements by one timer tick
export function tick(robot: Robot): void {
  tickArm(robot);
  tickRobot(robot);
}

// The two timers: the arm and the robot itself can run at different speeds
export function tickRobot(robot: Robot): void {
  if (robot.rest > 0) robot.rest--;
  if (robot.footMotion === "extending") {
    robot.foot++;
    if (robot.foot >= FOOT_OUT) robot.footMotion = null;
  } else if (robot.footMotion === "retracting") {
    robot.foot--;
    if (robot.foot <= FOOT_IN) robot.footMotion = null;
  }
  // a search waits until the arm is home
  if (!robot.footMotion && robot.search && !robot.task && !robot.homing) advance(robot, robot.search);
}

export function tickArm(robot: Robot): void {
  if (robot.armRest > 0) robot.armRest--;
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
