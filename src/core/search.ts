// The five search strategies of chapter 7 of the thesis: three look for a way out of a
// labyrinth (cave explorer, cave explorer+, Pledge), two for a given target (Bug, Corner).
//
// The robot is a circle, so it follows the walls along their outlines grown by its radius.
// Where grown outlines overlap they form one obstacle, which replaces the search of the
// original for objects sharing a corner.
import { ROBOT_RADIUS, type Obstacle } from "./labyrinth.ts";

export type Algorithm = "explorer" | "explorer+" | "pledge" | "bug" | "corner";
export type Point = { x: number; y: number };
// 1: turn right at an obstacle and keep it on the left, -1: the other way round
export type Side = 1 | -1;
export type Move = { turn: number } | { to: Point; heading: number };

export const TARGET_DISTANCE = ROBOT_RADIUS + 1.1 * 5; // Robot_Movement_Radius + Target_Faktor * Ziel_Radius
const FAR = 3000; // nothing of a labyrinth is that far away
// the robot fits through a gap of exactly its own width, as in laby9
const MARGIN = -0.05;
const EPS = 1e-6;

type Polygon = Point[]; // convex, counterclockwise

export function outlines(walls: readonly Obstacle[], radius = ROBOT_RADIUS + MARGIN): Polygon[] {
  return walls.map((wall) => {
    const [halfX, halfY, angle] =
      wall.kind === "box" ? [wall.halfX, wall.halfY, wall.angle] : [wall.radius, wall.radius, 0];
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const u = i * (halfX + radius);
      const v = j * (halfY + radius);
      return { x: wall.x + u * c - v * s, y: wall.y + u * s + v * c };
    });
  });
}

const add = (p: Point, angle: number, length: number): Point => ({ x: p.x + length * Math.cos(angle), y: p.y + length * Math.sin(angle) });
const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);
const direction = (a: Point, b: Point): number => Math.atan2(b.y - a.y, b.x - a.x);

// into [-PI, PI)
export function normalise(angle: number): number {
  const turn = 2 * Math.PI;
  const result = ((((angle + Math.PI) % turn) + turn) % turn) - Math.PI;
  return result > Math.PI - EPS ? -Math.PI : result;
}

// Signed distance to each edge line, negative inside
function sides(polygon: Polygon, p: Point): number[] {
  return polygon.map((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    return ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / distance(a, b);
  });
}

// Walls meant to be flush differ by rounding in the files, this much does not count
const FLUSH = 0.02;

// The part t of the line p + t * direction that lies `depth` inside a polygon
function clip(here: number[], there: number[], depth: number): [number, number] {
  let enter = -Infinity;
  let leave = Infinity;
  for (let i = 0; i < here.length; i++) {
    const d = here[i] + depth;
    const rate = there[i] - here[i];
    if (Math.abs(rate) < 1e-9) {
      if (d > -EPS) enter = Infinity; // runs along or outside this edge
    } else if (rate < 0) enter = Math.max(enter, -d / rate);
    else leave = Math.min(leave, -d / rate);
  }
  return [enter, leave];
}

// How far it is from p in a direction until an outline is entered, Infinity if never
export function reach(polygons: Polygon[], p: Point, angle: number): number {
  let nearest = Infinity;
  const ahead = add(p, angle, 1);
  for (const polygon of polygons) {
    const here = sides(polygon, p);
    const there = sides(polygon, ahead);
    const [from, to] = clip(here, there, FLUSH); // grazing is not entering
    if (to - from <= 1e-4 || to <= 1e-4) continue;
    nearest = Math.min(nearest, Math.max(0, clip(here, there, 0)[0]));
  }
  return nearest;
}

// The edge of the joined outlines that leaves p, coming from the direction `heading`
function follow(polygons: Polygon[], p: Point, heading: number, side: Side): { angle: number; length: number } | null {
  let best: { angle: number; length: number; rank: number } | null = null;
  for (const polygon of polygons) {
    for (let i = 0; i < polygon.length; i++) {
      let a = polygon[i];
      let b = polygon[(i + 1) % polygon.length];
      if (side < 0) [a, b] = [b, a];
      const length = distance(a, b);
      const angle = direction(a, b);
      const along = (p.x - a.x) * Math.cos(angle) + (p.y - a.y) * Math.sin(angle);
      const off = (p.y - a.y) * Math.cos(angle) - (p.x - a.x) * Math.sin(angle);
      if (Math.abs(off) > FLUSH || along < -FLUSH || along > length - FLUSH) continue;
      if (reach(polygons, p, angle) < 1e-3) continue; // runs straight into another wall
      // the sharpest turn towards the free side comes first, turning back comes last
      let rank = side * normalise(angle - heading);
      if (Math.abs(Math.abs(rank) - Math.PI) < EPS) rank = 2 * Math.PI;
      if (!best || rank < best.rank) best = { angle, length: length - along, rank };
    }
  }
  return best;
}

// The way out of the grown outlines for a robot that stands too close to a wall
function clearOf(polygons: Polygon[], start: Point): Point {
  let p = start;
  for (let tries = 0; tries < 20; tries++) {
    const polygon = polygons.find((other) => sides(other, p).every((d) => d < -EPS));
    if (!polygon) return p;
    const d = sides(polygon, p);
    const i = d.indexOf(Math.max(...d));
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    p = add(p, direction(a, b) - Math.PI / 2, -d[i] + 1e-4);
  }
  return p;
}

export interface Options {
  walls: readonly Obstacle[];
  x: number;
  y: number;
  heading: number;
  target: Point;
  side?: () => Side; // Bug and Corner choose at random, as in the original
}

// Yields the movements one after the other. The return value tells why it gave up.
// Reaching the target is checked by whoever carries out the movements.
export function* search(algorithm: Algorithm, options: Options): Generator<Move, string> {
  const polygons = outlines(options.walls);
  const { target } = options;
  const seeking = algorithm === "bug" || algorithm === "corner";
  const choose = (): Side => (seeking ? (options.side ?? ((): Side => (Math.random() < 0.5 ? 1 : -1)))() : 1);
  let p: Point = { x: options.x, y: options.y };
  let heading = options.heading;
  const start = heading;

  function* turnTo(angle: number, amount = normalise(angle - heading)): Generator<Move> {
    heading = angle;
    if (Math.abs(amount) > EPS) yield { turn: amount };
  }
  function* go(to: Point): Generator<Move> {
    p = to;
    yield { to, heading };
  }

  const out = clearOf(polygons, p);
  if (distance(p, out) > 0.01) {
    const before = heading;
    yield* turnTo(direction(p, out));
    yield* go(out);
    yield* turnTo(before);
  }

  for (let contacts = 0; contacts < 1000; contacts++) {
    // straight ahead until something is in the way
    if (seeking) yield* turnTo(direction(p, target));
    const free = reach(polygons, p, heading);
    const limit = seeking ? distance(p, target) : FAR;
    if (free >= limit) {
      yield* go(add(p, heading, limit));
      return seeking ? "The target cannot be reached" : "Nothing ahead any more";
    }
    if (free > 1e-3) yield* go(add(p, heading, free));
    else if (algorithm === "bug" && contacts > 0) return "No way to the target";

    const side = choose();
    const contact = p;
    let first: number | null = null; // direction of the first edge
    let turned = 0; // Total_Rotation, positive to the left
    const way: Point[] = [p]; // Bug: the way around the obstacle
    let nearest = 0; // index of the point of `way` closest to the target

    // around the obstacle
    for (let corners = 0; ; corners++) {
      if (corners > 2000) return "Going round in circles";
      const edge = follow(polygons, p, heading, side);
      if (!edge) return "Stuck";
      let amount = normalise(edge.angle - heading);

      if (first !== null && side * amount > EPS) {
        // a corner of the obstacle: is it the place to leave the wall?
        let leaveAt: number | null = null;
        let sweep = 0;
        if (algorithm === "pledge" && -turned > EPS && -turned <= amount + EPS) {
          sweep = -turned;
          leaveAt = start;
        } else if (algorithm === "explorer+") {
          const open = normalise(start - heading);
          if (open > EPS && open <= amount + EPS) {
            sweep = open;
            leaveAt = start;
          }
        } else if (algorithm === "corner") {
          const aim = normalise(direction(p, target) - heading);
          if (side * aim >= -EPS && side * aim <= side * amount + EPS) {
            sweep = aim;
            leaveAt = direction(p, target);
          }
        }
        if (leaveAt !== null && reach(polygons, p, leaveAt) > 1e-3) {
          yield* turnTo(leaveAt, sweep);
          break;
        }
      }

      turned += amount;
      yield* turnTo(edge.angle, amount);
      first ??= edge.angle;
      // the angle counter shows the start direction again: leave the wall
      const zero = algorithm === "pledge" ? Math.abs(turned) < EPS : algorithm === "explorer+" && Math.abs(normalise(turned)) < EPS;
      if (zero && reach(polygons, p, heading) > 1e-3) break;

      const length = Math.min(edge.length, reach(polygons, p, heading));
      if (algorithm === "bug") {
        // closed the round?
        const along = (contact.x - p.x) * Math.cos(heading) + (contact.y - p.y) * Math.sin(heading);
        const closes = corners > 0 && Math.abs(normalise(heading - first)) < EPS && along > -1e-3 && along <= length + 1e-3 &&
          distance(contact, add(p, heading, along)) < 1e-2;
        const part = closes ? Math.max(0, along) : length;
        const from = p;
        const aside = (target.x - from.x) * Math.cos(heading) + (target.y - from.y) * Math.sin(heading);
        const best = add(from, heading, Math.min(part, Math.max(0, aside)));
        if (distance(best, target) < distance(way[nearest], target) - 1e-3) {
          way.push(best);
          nearest = way.length - 1;
          yield* go(best);
        }
        yield* go(closes ? contact : add(from, heading, part));
        way.push(p);
        if (closes) {
          // back to the closest point, the shorter way
          const total = (points: Point[]): number => points.slice(1).reduce((sum, q, i) => sum + distance(points[i], q), 0);
          const onward = way.slice(0, nearest + 1);
          const back = way.slice(nearest).reverse();
          for (const q of (total(onward) <= total(back) ? onward : back).slice(1)) {
            if (distance(p, q) < 1e-3) continue;
            yield* turnTo(direction(p, q));
            yield* go(q);
          }
          break;
        }
      } else yield* go(add(p, heading, length));
    }
  }
  return "Gave up";
}
