// Walks an Inventor scene graph and lists all shapes with their world matrix.
// As in Open Inventor, a Separator restores transform and color, a Group does not.
import type { IvNode } from "./iv.ts";
import { identity, multiply, rotation, translation, type Mat4, type Vec3 } from "./math.ts";

export type Override = Record<string, number[]>;

export type Shape = { matrix: Mat4; color: Vec3; texture?: string; name?: string } & (
  | { kind: "cube"; width: number; height: number; depth: number }
  | { kind: "cylinder"; radius: number; height: number }
  | { kind: "cone"; radius: number; height: number }
  | { kind: "text"; text: string; size: number }
);

export function flatten(
  root: IvNode,
  overrides: Record<string, Override> = {},
  start: Mat4 = identity(),
  marks: Record<string, Mat4> = {}, // receives the matrix at every named node
): Shape[] {
  const shapes: Shape[] = [];
  let matrix = start;
  let color: Vec3 = [0.8, 0.8, 0.8];

  let texture: string | undefined;
  let size = 10; // of the font

  function visit(node: IvNode): void {
    const fields = { ...node.fields, ...(node.name ? overrides[node.name] : undefined) };
    const numbers = (name: string, fallback: number[]): number[] => (fields[name] as number[] | undefined) ?? fallback;
    const one = (name: string, fallback: number): number => numbers(name, [fallback])[0];
    if (node.name) marks[node.name] = matrix;

    switch (node.type) {
      case "Separator": {
        const saved = { matrix, color, texture, size };
        node.children.forEach(visit);
        ({ matrix, color, texture, size } = saved);
        break;
      }
      case "Group":
        node.children.forEach(visit);
        break;
      case "Translation": {
        const [x, y, z] = numbers("translation", [0, 0, 0]);
        matrix = multiply(matrix, translation(x, y, z));
        break;
      }
      case "Rotation": {
        const [x, y, z, angle] = numbers("rotation", [0, 0, 1, 0]);
        matrix = multiply(matrix, rotation([x, y, z], angle));
        break;
      }
      case "BaseColor":
        color = numbers("rgb", color) as Vec3;
        break;
      case "Material":
        color = numbers("diffuseColor", color) as Vec3;
        break;
      case "Texture2":
        texture = String(fields.filename?.[0] ?? "").replace(/\.rgb$/, "");
        break;
      case "Font":
        size = one("size", size);
        break;
      case "ClipPlane":
        break; // the terminal window clips at its frame
      case "Cube":
        shapes.push({ name: node.name, kind: "cube", matrix, color, texture, width: one("width", 2), height: one("height", 2), depth: one("depth", 2) });
        break;
      case "Cylinder":
        shapes.push({ name: node.name, kind: "cylinder", matrix, color, texture, radius: one("radius", 1), height: one("height", 2) });
        break;
      case "Cone":
        shapes.push({ kind: "cone", matrix, color, texture, radius: one("bottomRadius", 1), height: one("height", 2) });
        break;
      case "Text3":
        shapes.push({ name: node.name, kind: "text", matrix, color, size, text: String(fields.string?.[0] ?? "") });
        break;
      default:
        throw new Error(`Unsupported node ${node.type}`);
    }
  }

  visit(root);
  return shapes;
}
