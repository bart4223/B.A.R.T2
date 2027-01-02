// The examples of chapter 7: labyrinth, start, direction and target as in the figures
import type { Algorithm, Point } from "./search.ts";

export interface Example {
  name: string;
  labyrinth: string;
  algorithm: Algorithm;
  start: Point;
  heading: number;
  target: Point;
  outcome: "target" | "loop";
}

const UP = Math.PI / 2;
const way = (name: string, labyrinth: string, algorithm: Algorithm, x: number, y: number, tx: number, ty: number, outcome: Example["outcome"] = "target"): Example =>
  ({ name, labyrinth, algorithm, start: { x, y }, heading: UP, target: { x: tx, y: ty }, outcome });

export const EXAMPLES: Example[] = [
  way("Fig. 7.6 Cave explorer finds the exit", "laby10", "explorer", -200, 0, 620, -205),
  way("Fig. 7.7 Cave explorer circles a block", "laby9", "explorer", 0, 0, 620, 275, "loop"),
  way("Fig. 7.8 Cave explorer+ leaves the block", "laby9", "explorer+", 0, 0, 620, 275),
  way("Fig. 7.9 Cave explorer+ in a loop", "laby8", "explorer+", -200, 0, 620, -200, "loop"),
  way("Fig. 7.10 Pledge passes the block", "laby9", "pledge", 0, 0, 620, 275),
  way("Fig. 7.11 Pledge escapes", "laby8", "pledge", -200, 0, 620, -200),
  way("Fig. 7.15 Bug reaches the target", "laby+10", "bug", -110, -150, 60, 500),
  way("Fig. 7.17 Corner reaches the target", "laby+11", "corner", 0, 40, 100, 470),
];
