// The menus of the terminal window of the original (Terminal_SelectionCB)
import type { Command } from "./commands.ts";
import type { Algorithm } from "./search.ts";

export type Layer = "none" | "manual" | "manualJoint" | "auto" | "autoRobot" | "autoJoint" | "load";

export interface Terminal {
  layer: Layer;
  file: string; // name typed in the load menu
  alarm: string;
  action: string;
  info: string;
}

const PREFIX = "laby";
const LONGEST = 10; // characters of a file name

export function createTerminal(): Terminal {
  return { layer: "none", file: PREFIX, alarm: "", action: "", info: "" };
}

const SEARCHES: Record<string, [Algorithm, string]> = {
  SIMPLE_KEY: ["explorer", "SIMPLE SEARCH RUN"],
  MODULO_KEY: ["explorer+", "MODULO SEARCH RUN"],
  PLEDGE_KEY: ["pledge", "PLEDGE SEARCH RUN"],
  BUG_KEY: ["bug", "BUG SEARCH RUN"],
  CORNER_KEY: ["corner", "CORNER SEARCH RUN"],
};

// Writes the three lines of the news screen, undefined keeps a line
function news(terminal: Terminal, alarm?: string, action?: string, info?: string): void {
  if (alarm !== undefined) terminal.alarm = alarm;
  if (action !== undefined) terminal.action = action;
  if (info !== undefined) terminal.info = info;
}

// A key of the terminal is pressed. Returns what B.A.R.T is to do.
export function press(terminal: Terminal, key: string): Command | null {
  const { layer } = terminal;
  const go = (next: Layer): void => void (terminal.layer = next);

  switch (key) {
    case "MANUAL_KEY":
    case "AUTO_KEY": {
      if (layer === "manualJoint" || layer === "autoRobot" || layer === "autoJoint") return null;
      const manual = key === "MANUAL_KEY";
      news(terminal, "", manual ? "MANUAL" : "AUTOMATIC", "");
      go(manual ? "manual" : "auto");
      return null;
    }
    case "LOAD_KEY":
      if (layer === "manualJoint" || layer === "autoRobot" || layer === "autoJoint") return null;
      terminal.file = PREFIX;
      news(terminal, "", "File:", terminal.file);
      go("load");
      return null;
    case "BACK_KEY":
      if (layer === "manualJoint") go("manual");
      else if (layer === "autoRobot" || layer === "autoJoint") go("auto");
      else {
        news(terminal, "", "", "");
        go("none");
      }
      return null;
    case "VIEW_KEY":
      return { do: "view" };
    case "STOP_KEY":
      if (layer !== "autoRobot") return null;
      news(terminal, "", "", "");
      return { do: "stop" };
    case "EXIT_KEY":
      return { do: "exit" };
    case "ROBOT_KEY":
      if (layer === "manual") {
        news(terminal, "", "MANUAL ROBOT", "USE CURSOR");
        return { do: "robot" };
      }
      if (layer === "auto") {
        news(terminal, "", "AUTO ROBOT", "");
        go("autoRobot");
      }
      return null;
    case "JOINT_KEY":
      if (layer === "manual") {
        news(terminal, "", "MANUAL JOINT", "");
        go("manualJoint");
      } else if (layer === "auto") {
        news(terminal, "", "AUTO JOINT", "");
        go("autoJoint");
      }
      return null;
    case "PICKUP_KEY":
    case "TAKEOFF_KEY":
    case "STARTPOS_KEY":
      news(terminal, "", undefined, "");
      return { do: key === "PICKUP_KEY" ? "take" : key === "TAKEOFF_KEY" ? "put" : "home" };
    case "DELETE_KEY":
      if (terminal.file.length > PREFIX.length) terminal.file = terminal.file.slice(0, -1);
      news(terminal, "", "File:", terminal.file);
      return null;
    case "ENTER_KEY": {
      const name = terminal.file;
      terminal.file = PREFIX;
      return { do: "load", name };
    }
  }
  const joint = /^JOINT([1-5])_KEY$/.exec(key);
  if (joint) {
    news(terminal, "", `JOINT ${joint[1]}`, "USE CURSOR");
    return { do: "joint", joint: Number(joint[1]) - 1 };
  }
  const character = /^NUMBER(\d)_KEY$/.exec(key)?.[1] ?? (key === "PLUS_KEY" ? "+" : null);
  if (character !== null) {
    if (terminal.file.length < LONGEST) terminal.file += character;
    news(terminal, "", "File:", terminal.file);
    return null;
  }
  const search = SEARCHES[key];
  if (search) {
    news(terminal, "", search[1], "");
    return { do: "search", algorithm: search[0] };
  }
  return null;
}

// What became of a command: a refusal shows in the alarm line
export function report(terminal: Terminal, command: Command, refused: string | null): void {
  if (command.do === "load") news(terminal, refused ? "FILE NOT LOADED" : "", refused ? "" : "FILE LOADED", "");
  else if (refused) news(terminal, refused.toUpperCase());
}
