// Forward and inverse kinematics of the arm, after ability.cxx of the original
import { isAllowed, normalize } from "./joints.ts";
import type { Vec3 } from "./math.ts";

// Construction data: height of the arm base, upper arm, forearm, tool
const D1 = 32;
const D2 = 6;
const L2 = 42;
const L3 = 44;
const D3 = 20;

export interface Base {
  x: number;
  y: number;
  heading: number;
  lift: number; // height the rotation foot lifts the robot
}

// Forward kinematics: where is the tool point?
export function toolPosition(joints: readonly number[], base: Base): Vec3 {
  const t1 = joints[0] + base.heading;
  const t2 = joints[1] - Math.PI / 2;
  const t23 = t2 + joints[2] + Math.PI / 2;
  const t234 = t23 + joints[3] + Math.PI / 2;
  const radius = D3 * Math.sin(t234) + L3 * Math.cos(t23) + L2 * Math.cos(t2);
  const height = D3 * Math.cos(t234) - L3 * Math.sin(t23) - L2 * Math.sin(t2) + D1 + D2;
  return [base.x + radius * Math.cos(t1), base.y + radius * Math.sin(t1), height + base.lift];
}

// Inverse kinematics with the tool pointing down. Returns the five joint
// angles, or null if the point cannot be reached within the joint limits.
export function solve(point: Vec3, base: Base): number[] | null {
  const dx = point[0] - base.x;
  const dy = point[1] - base.y;
  const theta1 = Math.atan2(dy, dx);
  const x = Math.hypot(dx, dy);
  const y = D1 + D2 - D3 - (point[2] - base.lift);
  const c3 = (x * x + y * y - L2 * L2 - L3 * L3) / (2 * L2 * L3);
  if (Math.abs(c3) > 1) return null;
  const s3 = Math.sqrt(1 - c3 * c3); // joint 3 only bends one way
  const a = L3 * c3 + L2;
  const b = L3 * s3;
  const theta3 = Math.atan2(s3, c3);
  const theta2 = Math.atan2(y * a - x * b, x * a + y * b);
  const theta4 = Math.PI - theta2 - theta3;
  const joints = [
    theta1 - base.heading,
    theta2 + Math.PI / 2,
    theta3 - Math.PI / 2,
    theta4 - Math.PI / 2,
    theta1,
  ].map(normalize);
  return joints.every((angle, i) => isAllowed(i, angle)) ? joints : null;
}
