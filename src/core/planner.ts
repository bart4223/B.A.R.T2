// Finds a way for the arm without collisions: a list of poses, driven one after the other
import { collides, type World } from "./collision.ts";
import { HOME, atTarget, stepTowards } from "./joints.ts";

// Is the way from one pose to the next free? It is driven exactly like the real movement.
export function isFree(from: readonly number[], to: readonly number[], world: World): boolean {
  let joints = [...from];
  let started = !collides(joints, world); // a start that already touches may move away
  for (let step = 0; step < 200 && !atTarget(joints, to); step++) {
    joints = stepTowards(joints, to);
    const hit = collides(joints, world);
    if (hit && started) return false;
    started ||= !hit;
  }
  return !collides(joints, world);
}

export function isFreeWay(from: readonly number[], way: readonly number[][], world: World): boolean {
  return way.every((pose, i) => isFree(i ? way[i - 1] : from, pose, world));
}

// Tries the direct way first, then detours over the given poses and over the home position
export function plan(
  from: readonly number[],
  to: readonly number[],
  world: World,
  detours: readonly number[][],
): number[][] | null {
  const home = [...HOME];
  const turned = [to[0], ...home.slice(1)]; // turn the base first, while the arm is high
  const poses = [home, turned, ...detours];
  const ways: number[][][] = [[]];
  for (const a of poses) ways.push([a]);
  for (const a of poses) for (const b of poses) if (a !== b) ways.push([a, b]);
  const way = ways.find((via) => isFreeWay(from, [...via, [...to]], world));
  return way ? [...way, [...to]] : null;
}
