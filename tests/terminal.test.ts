import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { parse, suggest } from "../src/core/console.ts";
import { fromIv, pick, toIv, turned, wall } from "../src/core/editor.ts";
import { parseIv } from "../src/core/iv.ts";
import { obstacles } from "../src/core/labyrinth.ts";
import { flatten } from "../src/core/scene.ts";
import { createTerminal, press, report } from "../src/core/terminal.ts";

const read = (path: string) => readFileSync(new URL(`../resources/${path}`, import.meta.url), "utf8");

test("the screens of the terminal are read", () => {
  for (const name of readdirSync(new URL("../resources/terminal/", import.meta.url)))
    assert.ok(flatten(parseIv(read(`terminal/${name}`))).length > 1, name);
});

test("menus lead to the commands", () => {
  const t = createTerminal();
  assert.equal(press(t, "ROBOT_KEY"), null);
  press(t, "AUTO_KEY");
  press(t, "ROBOT_KEY");
  assert.equal(t.layer, "autoRobot");
  assert.deepEqual(press(t, "PLEDGE_KEY"), { do: "search", algorithm: "pledge" });
  assert.equal(t.action, "PLEDGE SEARCH RUN");
  assert.equal(press(t, "MANUAL_KEY"), null);
  assert.equal(t.layer, "autoRobot");
  assert.deepEqual(press(t, "STOP_KEY"), { do: "stop" });
  press(t, "BACK_KEY");
  press(t, "MANUAL_KEY");
  press(t, "JOINT_KEY");
  assert.deepEqual(press(t, "JOINT3_KEY"), { do: "joint", joint: 2 });
});

test("a file name is typed and loaded", () => {
  const t = createTerminal();
  press(t, "LOAD_KEY");
  for (const key of ["PLUS_KEY", "NUMBER1_KEY", "NUMBER5_KEY", "DELETE_KEY", "NUMBER0_KEY"]) press(t, key);
  const command = press(t, "ENTER_KEY")!;
  assert.deepEqual(command, { do: "load", name: "laby+10" });
  report(t, command, "no such file");
  assert.equal(t.alarm, "FILE NOT LOADED");
});

test("console lines", () => {
  assert.deepEqual(parse(" load laby+3.iv "), { do: "load", name: "laby+3" });
  assert.deepEqual(parse("joint 2"), { do: "joint", joint: 1 });
  assert.deepEqual(parse("speed joint 0.5"), { do: "speed", of: "joint", value: 0.5 });
  assert.deepEqual(parse("target -10 20"), { do: "target", x: -10, y: 20 });
  assert.equal(typeof parse("joint 6"), "string");
  assert.equal(typeof parse("fly"), "string");
  assert.deepEqual(parse("Application.dark ON"), { do: "dark", mode: "on" });
  assert.deepEqual(parse("application.Dark auto"), { do: "dark", mode: "auto" });
  assert.equal(typeof parse("application.dark"), "string");
});

test("the editor writes every labyrinth of the original so that it reads the same", () => {
  for (const name of readdirSync(new URL("../resources/laby/", import.meta.url))) {
    const source = read(`laby/${name}`);
    const again = toIv(fromIv(source));
    const round = (text: string) => obstacles(text).map((o) => JSON.stringify(o, (_, v) => (typeof v === "number" ? Math.round(v * 100) / 100 + 0 : v))).sort();
    assert.deepEqual(round(again), round(source), name);
  }
});

test("walls are drawn, picked and turned", () => {
  const drawn = wall(100, 0, -100, 0);
  assert.equal(drawn.length, 200);
  assert.equal(drawn.angle, 0);
  assert.equal(pick([drawn], 90, 3), 0);
  assert.equal(pick([turned(drawn, Math.PI / 2)], 90, 3), -1);
});

test("the console suggests the rest of a command", () => {
  const names = ["laby1", "laby10"];
  assert.equal(suggest("lo", names), "load ");
  assert.equal(suggest("load l", names), "load laby1");
  assert.equal(suggest("load laby1", names), null);
  assert.equal(suggest("application.d", names), "Application.Dark ");
  assert.equal(suggest("Application.dark a", names), "Application.Dark Auto");
  assert.equal(suggest("speed d", names), "speed drive ");
  assert.equal(suggest("", names), null);
  assert.equal(suggest("fly", names), null);
});
