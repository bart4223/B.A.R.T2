// The console: the original prints its messages there and asks for the file to load
import type { Command } from "./commands.ts";
import type { Algorithm } from "./search.ts";

export const HELP = [
  "load <name>          load a labyrinth, load none for the free floor",
  "list                 names of all labyrinths",
  "robot | joint <1-5>  what the arrow keys move",
  "search <name>        explorer, explorer+, pledge, bug or corner",
  "stop                 stop the search",
  "target <x> <y>       put the target there",
  "take | put | home    ball and arm",
  "speed drive|joint <0.5|1|2|4>",
  "view | status | reset | clear",
  "Application.Dark On|Off|Auto",
];

const ALGORITHMS: Algorithm[] = ["explorer", "explorer+", "pledge", "bug", "corner"];
const PLAIN = ["take", "put", "home", "stop", "view", "reset", "help", "list", "status", "clear"] as const;

// The command of a line, or what is wrong with it
export function parse(line: string): Command | string {
  const [word = "", ...args] = line.trim().split(/\s+/);
  const name = word.toLowerCase();
  const plain = PLAIN.find((other) => other === name);
  if (plain) return args.length ? `${plain} takes no value` : { do: plain };
  if (name === "robot" && !args.length) return { do: "robot" };
  if (name === "joint") {
    const joint = Number(args[0]);
    return args.length === 1 && Number.isInteger(joint) && joint >= 1 && joint <= 5 ? { do: "joint", joint: joint - 1 } : "joint <1-5>";
  }
  if (name === "search") {
    const algorithm = ALGORITHMS.find((other) => other === args[0]?.toLowerCase());
    return args.length === 1 && algorithm ? { do: "search", algorithm } : `search ${ALGORITHMS.join("|")}`;
  }
  if (name === "application.dark") {
    const mode = (["on", "off", "auto"] as const).find((other) => other === args[0]?.toLowerCase());
    return args.length === 1 && mode ? { do: "dark", mode } : "Application.Dark On|Off|Auto";
  }
  if (name === "load") {
    if (args.length !== 1) return "load <name>";
    return { do: "load", name: args[0] === "none" ? "" : args[0].replace(/\.iv$/i, "") };
  }
  if (name === "speed") {
    const value = Number(args[1]);
    return args.length === 2 && (args[0] === "drive" || args[0] === "joint") && [0.5, 1, 2, 4].includes(value)
      ? { do: "speed", of: args[0], value }
      : "speed drive|joint <0.5|1|2|4>";
  }
  if (name === "target") {
    const [x, y] = args.map(Number);
    return args.length === 2 && Number.isFinite(x) && Number.isFinite(y) ? { do: "target", x, y } : "target <x> <y>";
  }
  return `Unknown command "${word}", try help`;
}

const WORDS = [...PLAIN, "robot", "joint ", "load ", "search ", "speed ", "target ", "Application.Dark "];

// The line Tab would make of what is typed, or null. names are the labyrinths.
export function suggest(line: string, names: string[]): string | null {
  const typed = line.toLowerCase();
  if (!typed) return null;
  const candidates = !typed.includes(" ")
    ? WORDS
    : [
        ...[1, 2, 3, 4, 5].map((joint) => `joint ${joint}`),
        ...["none", ...names].map((name) => `load ${name}`),
        ...ALGORITHMS.map((algorithm) => `search ${algorithm}`),
        ...["drive", "joint"].flatMap((of) => [`speed ${of} `, ...[0.5, 1, 2, 4].map((value) => `speed ${of} ${value}`)]),
        ...["On", "Off", "Auto"].map((mode) => `Application.Dark ${mode}`),
      ];
  if (candidates.some((other) => other.toLowerCase() === typed && !other.endsWith(" "))) return null;
  return candidates.find((other) => other.length > typed.length && other.toLowerCase().startsWith(typed)) ?? null;
}
