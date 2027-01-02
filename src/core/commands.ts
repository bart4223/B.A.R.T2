// What the terminal window and the console can tell B.A.R.T to do
import type { Algorithm } from "./search.ts";

export type Command =
  | { do: "robot" }
  | { do: "joint"; joint: number } // 0 to 4
  | { do: "search"; algorithm: Algorithm }
  | { do: "take" | "put" | "home" | "stop" | "view" | "reset" | "exit" | "help" | "list" | "status" | "clear" }
  | { do: "load"; name: string } // "" is the free floor
  | { do: "dark"; mode: "on" | "off" | "auto" }
  | { do: "speed"; of: "drive" | "joint"; value: number }
  | { do: "target"; x: number; y: number };
