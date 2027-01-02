// Does the arm touch the chassis, the wheels, the floor, the ball or a wall?
// Everything is calculated in the robot frame: x to the right, y forward.
import { depth, type Obstacle } from "./labyrinth.ts";
import { toolPosition } from "./kinematics.ts";
import type { IvNode } from "./iv.ts";
import { flatten } from "./scene.ts";
import type { Vec3 } from "./math.ts";

export interface Box {
  min: Vec3;
  max: Vec3;
}

// Half the thickness of the arm plus a little room
export const CLEARANCE = 4;

// One box around every part of bart.iv that does not move with the arm
export function chassisBoxes(bart: IvNode): Box[] {
  // the chassis is the group with the rotation foot and without the arm
  const has = (node: IvNode, name: string): boolean => node.name === name || node.children.some((c) => has(c, name));
  const find = (node: IvNode): IvNode | undefined =>
    has(node, "Fussbein") && !has(node, "Gelenk_Theta1") ? node : node.children.map(find).find(Boolean);
  const chassis = find(bart)!;
  return flatten(chassis).flatMap((shape) => {
    if (shape.kind === "text" || shape.kind === "cone") return [];
    const half: Vec3 =
      shape.kind === "cube" ? [shape.width / 2, shape.height / 2, shape.depth / 2] : [shape.radius, shape.height / 2, shape.radius];
    const m = shape.matrix;
    const reach = [0, 1, 2].map((row) => half.reduce((sum, h, col) => sum + Math.abs(m[col * 4 + row]) * h, 0));
    return [{
      min: reach.map((r, i) => m[12 + i] - r) as Vec3,
      max: reach.map((r, i) => m[12 + i] + r) as Vec3,
    }];
  });
}

const L2 = 42;
const L3 = 44;
const SHOULDER = 38;

// The arm as four straight pieces: upper arm, forearm, its rear end and the tool
export function armPoints(joints: readonly number[]): { links: [Vec3, Vec3][]; tool: Vec3 } {
  const azimuth = joints[0] + Math.PI / 2;
  const t2 = joints[1] - Math.PI / 2;
  const t23 = t2 + joints[2] + Math.PI / 2;
  const at = (radius: number, z: number): Vec3 => [radius * Math.cos(azimuth), radius * Math.sin(azimuth), z];
  const elbowR = L2 * Math.cos(t2);
  const elbowZ = SHOULDER - L2 * Math.sin(t2);
  const along = (length: number): Vec3 => at(elbowR + length * Math.cos(t23), elbowZ - length * Math.sin(t23));
  const elbow = at(elbowR, elbowZ);
  const wrist = along(L3);
  const tool = toolPosition(joints, { x: 0, y: 0, heading: Math.PI / 2, lift: 0 });
  return { links: [[at(0, SHOULDER), elbow], [elbow, wrist], [elbow, along(-L3)], [wrist, tool]], tool };
}

const distance = (p: Vec3, box: Box): number =>
  Math.hypot(...p.map((v, i) => Math.max(box.min[i] - v, 0, v - box.max[i])));

export interface World {
  chassis: Box[];
  floor: number; // height of the floor, below zero while the robot stands on its foot
  ball: Vec3 | null; // the ball on the floor
  carried: number; // radius of the ball at the tool, 0 without one
  walls: Obstacle[]; // the labyrinth, in the robot frame
}

export function collides(joints: readonly number[], world: World): boolean {
  const { links, tool } = armPoints(joints);
  const hits = (p: Vec3, thickness: number): boolean =>
    p[2] < world.floor + thickness - 0.01 ||
    world.chassis.some((box) => distance(p, box) < thickness) ||
    world.walls.some((wall) => p[2] - thickness < world.floor + wall.height && depth(p[0], p[1], thickness, wall) > 0);
  for (const [index, [from, to]] of links.entries()) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const steps = Math.ceil(length / 2);
    for (let n = 0; n <= steps; n++) {
      const p = from.map((v, i) => v + ((to[i] - v) * n) / steps) as Vec3;
      if (hits(p, CLEARANCE)) return true;
      // only the tool may touch the ball
      if (world.ball && index < 3 && Math.hypot(...p.map((v, i) => v - world.ball![i])) < CLEARANCE + 5) return true;
    }
  }
  // the carried ball hangs below the tool
  return world.carried > 0 && hits([tool[0], tool[1], tool[2] - world.carried], world.carried);
}
