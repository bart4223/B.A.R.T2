// The labyrinths of the original: walls, columns and cones on the floor
import { parseIv } from "./iv.ts";
import { flatten } from "./scene.ts";

// The robot is a circle of this radius when it drives (Robot_Movement_Radius)
export const ROBOT_RADIUS = 75;

export type Obstacle = { x: number; y: number; height: number } & (
  | { kind: "box"; halfX: number; halfY: number; angle: number }
  | { kind: "circle"; radius: number }
);

export function obstacles(source: string): Obstacle[] {
  return flatten(parseIv(source)).map((shape): Obstacle => {
    if (shape.kind === "text") throw new Error("Unexpected text in a labyrinth");
    const m = shape.matrix;
    const at = { x: m[12], y: m[13] };
    if (shape.kind !== "cube") return { ...at, kind: "circle", radius: shape.radius, height: shape.height };
    return { ...at, kind: "box", halfX: shape.width / 2, halfY: shape.height / 2, angle: Math.atan2(m[1], m[0]), height: shape.depth };
  });
}

// How far a circle reaches into an obstacle, zero or less if they are apart
export function depth(x: number, y: number, radius: number, obstacle: Obstacle): number {
  const dx = x - obstacle.x;
  const dy = y - obstacle.y;
  if (obstacle.kind === "circle") return radius + obstacle.radius - Math.hypot(dx, dy);
  const c = Math.cos(obstacle.angle);
  const s = Math.sin(obstacle.angle);
  const outX = Math.abs(dx * c + dy * s) - obstacle.halfX;
  const outY = Math.abs(dy * c - dx * s) - obstacle.halfY;
  const outside = Math.hypot(Math.max(outX, 0), Math.max(outY, 0));
  return radius - (outside > 0 ? outside : Math.max(outX, outY));
}

// The sum over all obstacles, so that leaving one wall cannot lead into another
export function deepest(x: number, y: number, radius: number, walls: readonly Obstacle[]): number {
  return walls.reduce((sum, wall) => sum + Math.max(0, depth(x, y, radius, wall)), 0);
}

export function blocked(x: number, y: number, radius: number, walls: readonly Obstacle[]): boolean {
  return walls.some((wall) => depth(x, y, radius, wall) > 0);
}
