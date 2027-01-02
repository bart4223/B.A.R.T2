// The ball: where it is, whether the arm can reach it, picking it up and putting it down
import { solve, type Base } from "./kinematics.ts";
import type { Vec3 } from "./math.ts";

export const BALL_RADIUS = 5;
export const PUT_DISTANCE = 75; // the ball is put down this far in front of the robot

// Radii of the ring on the floor in which the tool reaches the ball
export const REACH_MIN = 21;
export const REACH_MAX = 81;

export interface Spot {
  x: number;
  y: number;
}

// Is the spot covered by the chassis and the wheels?
export function underRobot(spot: Spot, base: Base): boolean {
  const dx = spot.x - base.x;
  const dy = spot.y - base.y;
  const forward = dx * Math.cos(base.heading) + dy * Math.sin(base.heading);
  const side = dx * Math.sin(base.heading) - dy * Math.cos(base.heading);
  return Math.abs(side) < 40 && forward > -62 && forward < 60;
}

// The tool touches the top of the ball
export function grip(spot: Spot, base: Base): number[] | null {
  const point: Vec3 = [spot.x, spot.y, 2 * BALL_RADIUS];
  return underRobot(spot, base) ? null : solve(point, base);
}
