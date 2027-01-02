// The labyrinth editor: walls, columns and cones, read from and written to the IV format
import { parseIv } from "./iv.ts";
import { depth, type Obstacle } from "./labyrinth.ts";
import { flatten } from "./scene.ts";

export type Kind = "wall" | "column" | "cone";

export interface Piece {
  kind: Kind;
  x: number;
  y: number;
  length: number; // walls
  width: number; // thickness of a wall
  angle: number; // walls, 0 ... PI
  radius: number; // columns and cones
  height: number;
  texture: string; // "" is plain grey
}

export const SNAP = 5;
const WIDTH = 10;
const HEIGHT = 100;

export const snap = (value: number): number => Math.round(value / SNAP) * SNAP || 0;

const half = (angle: number): number => {
  const result = ((angle % Math.PI) + Math.PI) % Math.PI;
  return result > Math.PI - 1e-6 ? 0 : result;
};

export function piece(kind: Kind, x: number, y: number, texture = ""): Piece {
  return { kind, x, y, length: 200, width: WIDTH, angle: 0, radius: 30, height: HEIGHT, texture };
}

// A wall drawn from one point to another
export function wall(x0: number, y0: number, x1: number, y1: number, texture = ""): Piece {
  return {
    ...piece("wall", (x0 + x1) / 2, (y0 + y1) / 2, texture),
    length: Math.round(Math.hypot(x1 - x0, y1 - y0)),
    angle: half(Math.atan2(y1 - y0, x1 - x0)),
  };
}

export function turned(of: Piece, by: number): Piece {
  return { ...of, angle: half(of.angle + by) };
}

export function obstacle(of: Piece): Obstacle {
  const at = { x: of.x, y: of.y, height: of.height };
  return of.kind === "wall"
    ? { ...at, kind: "box", halfX: of.length / 2, halfY: of.width / 2, angle: of.angle }
    : { ...at, kind: "circle", radius: of.radius };
}

// The topmost piece at a point, -1 if there is none
export function pick(pieces: readonly Piece[], x: number, y: number, slack = 8): number {
  for (let i = pieces.length - 1; i >= 0; i--) if (depth(x, y, slack, obstacle(pieces[i])) > 0) return i;
  return -1;
}

export function fromIv(source: string): Piece[] {
  return flatten(parseIv(source)).flatMap((shape): Piece[] => {
    if (shape.kind === "text") return [];
    const m = shape.matrix;
    const base = piece("wall", m[12], m[13], shape.texture ?? "");
    if (shape.kind === "cube")
      return [{ ...base, length: shape.width, width: shape.height, height: shape.depth, angle: half(Math.atan2(m[1], m[0])) }];
    return [{ ...base, kind: shape.kind === "cone" ? "cone" : "column", radius: shape.radius, height: shape.height }];
  });
}

const number = (value: number): string => String(Math.round(value * 1e4) / 1e4);

// In the layout of the original files: cubes first, then cylinders, then cones
export function toIv(pieces: readonly Piece[]): string {
  const order: Kind[] = ["wall", "column", "cone"];
  const nodes = [...pieces].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((p) => {
    const look = p.texture ? `Texture2 { filename "${p.texture}.rgb" }` : "BaseColor { rgb 0.8 0.8 0.8 }";
    const shape =
      p.kind === "wall" ? `Cube { width ${number(p.length)} height ${number(p.width)} depth ${number(p.height)} }`
      : p.kind === "column" ? `Cylinder { radius ${number(p.radius)} height ${number(p.height)} }`
      : `Cone { bottomRadius ${number(p.radius)} height ${number(p.height)} }`;
    const turn = p.kind === "wall" ? `0 0 1  ${number(p.angle)}` : "1 0 0  1.5708"; // round shapes stand along y
    return [
      "  Separator {",
      `    ${look}`,
      `    Translation { translation ${number(p.x)} ${number(p.y)} ${number(p.height / 2)} }`,
      `    Rotation { rotation ${turn} }`,
      `    ${shape}`,
      "  }",
    ].join("\n");
  });
  return ["#Inventor V2.1 ascii", "", "# B.A.R.T labyrinth", "", "Separator {", ...nodes, "}", ""].join("\n");
}
