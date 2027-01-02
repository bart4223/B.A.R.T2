import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import bartSource from "../../resources/bart.iv";
import floorImage from "../../resources/bluerock.png";
import { multiply, scaling, translation, type Mat4 } from "../core/math.ts";
import { BALL_RADIUS, REACH_MAX, REACH_MIN, grip } from "../core/ball.ts";
import { chassisBoxes } from "../core/collision.ts";
import { toolPosition } from "../core/kinematics.ts";
import { flatten, type Shape } from "../core/scene.ts";
import { TICK_MS, base, createRobot, drive, enter, home, isBusy, lift, moveJoint, placement, pose, putDown, take, startSearch, stopSearch, tickArm, tickRobot, turn, type Robot } from "../core/robot.ts";
import { drawIcon } from "./icon.ts";
import { LABYRINTHS, PLAN_COLORS, TEXTURES } from "./labyrinths.ts";
import { terminalView } from "./terminalView.ts";
import { consoleView } from "./consoleView.ts";
import { editorView, type Library } from "./editorView.ts";
import type { Command } from "../core/commands.ts";
import { blocked, obstacles } from "../core/labyrinth.ts";
import { parseIv } from "../core/iv.ts";
import { EXAMPLES } from "../core/examples.ts";
import type { Algorithm } from "../core/search.ts";

const bart = parseIv(bartSource);
const chassis = chassisBoxes(bart);
let robot = createRobot(chassis);
let target: "robot" | "joint" | null = "robot";
let joint = 0;
let robotView = false;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");

// Scene, z is up as in the original
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const scene = new THREE.Scene();
const overview = new THREE.PerspectiveCamera(45, 1, 1, 8000);
overview.up.set(0, 0, 1);
overview.position.set(270, -190, 190);
const eye = new THREE.PerspectiveCamera(60, 1, 30, 8000) // near plane hides the arm the camera sits in;
eye.up.set(0, 0, 1);
const controls = new OrbitControls(overview, canvas);
controls.target.set(0, 0, 40);
controls.maxPolarAngle = Math.PI / 2 - 0.02;

const headlight = new THREE.DirectionalLight(0xffffff, 2);
const ambient = new THREE.AmbientLight(0xffffff, 0.9);
scene.add(headlight, headlight.target, ambient);

// Lights of the modern look: sky light and a sun that casts soft shadows
const sky = new THREE.HemisphereLight(0xffffff, 0x5a6170, 1.6);
const sun = new THREE.DirectionalLight(0xfff2e0, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 4;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.5;
Object.assign(sun.shadow.camera, { near: 1, far: 1500 });
scene.add(sky, sun, sun.target);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const floorTexture = new THREE.TextureLoader().load(floorImage);
floorTexture.colorSpace = THREE.SRGBColorSpace;
const classicFloor = new THREE.MeshLambertMaterial({ map: floorTexture, color: 0x00ff00 });
const modernFloor = new THREE.MeshStandardMaterial({ roughness: 0.95 });
const floor = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(1500, 1500), classicFloor);
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(1500, 30, 0x000000, 0x000000);
grid.rotation.x = Math.PI / 2;
grid.position.z = 0.2;
grid.material.transparent = true;
grid.material.opacity = 0.25;
scene.add(grid);

// One mesh per shape, only the matrices change afterwards
const box = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 48);

function label(text: string, color: THREE.Color): THREE.Mesh {
  const image = document.createElement("canvas");
  image.width = 512;
  image.height = 128;
  const g = image.getContext("2d")!;
  g.font = "96px serif";
  g.textAlign = "center";
  g.fillStyle = `#${color.getHexString()}`;
  g.fillText(text, 256, 96);
  const geometry = new THREE.PlaneGeometry(512 / 9.6, 128 / 9.6);
  geometry.translate(0, 32 / 9.6, 0); // baseline at the origin
  const texture = new THREE.CanvasTexture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }));
}

// Classic and modern material of every robot part
const looks: { mesh: THREE.Mesh; classic: THREE.Material; modern: THREE.Material }[] = [];

function createMesh(shape: Shape): THREE.Mesh {
  const color = new THREE.Color().setRGB(...shape.color, THREE.SRGBColorSpace);
  const mesh =
    shape.kind === "text"
      ? label(shape.text, color)
      : new THREE.Mesh(shape.kind === "cube" ? box : cylinder, new THREE.MeshLambertMaterial({ color }));
  mesh.matrixAutoUpdate = false;
  if (shape.kind !== "text") {
    mesh.castShadow = mesh.receiveShadow = true;
    const modern = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.25 });
    looks.push({ mesh, classic: mesh.material as THREE.Material, modern });
  }
  scene.add(mesh);
  return mesh;
}

const meshes = flatten(bart).map(createMesh);

// The walls of the labyrinth, rebuilt when another one is chosen
const labySelect = $<HTMLSelectElement>("laby");

// The labyrinths of the original and the own ones of the editor, which are kept in the browser
const OWN = "bart.labyrinths";
const own: Record<string, string> = {};
try {
  const saved = JSON.parse(localStorage.getItem(OWN) ?? "{}");
  for (const [name, iv] of Object.entries(saved)) if (typeof iv === "string" && !(name in LABYRINTHS)) own[name] = iv;
} catch {
  // storage is optional, there are no own labyrinths then
}

function sourceOf(name: string): string | undefined {
  if (Object.hasOwn(LABYRINTHS, name)) return LABYRINTHS[name];
  return Object.hasOwn(own, name) ? own[name] : undefined;
}

function listLabyrinths(): void {
  const chosen = labySelect.value;
  labySelect.length = 1; // "none"
  for (const name of [...Object.keys(LABYRINTHS), ...Object.keys(own).sort()]) labySelect.add(new Option(name, name));
  labySelect.value = sourceOf(chosen) === undefined ? "" : chosen;
}
listLabyrinths();
const labyrinth = new THREE.Group();
scene.add(labyrinth);
const textures = new Map<string, THREE.Texture>();

function texture(name: string): THREE.Texture {
  let map = textures.get(name);
  if (!map) {
    map = new THREE.TextureLoader().load(TEXTURES[name]);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    textures.set(name, map);
  }
  return map;
}

const TILE = 100; // one picture covers this length of a wall, as high as the walls are

// A box whose texture repeats along the wall and stands upright on all sides
function wallBox(width: number, height: number, depth: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / TILE;
    const y = position.getY(i) / TILE;
    const z = position.getZ(i) / TILE;
    if (normal.getX(i)) uv.setXY(i, y, z);
    else if (normal.getY(i)) uv.setXY(i, x, z);
    else uv.setXY(i, x, y);
  }
  return geometry;
}

// Round shapes stand along y, as in Inventor; the file turns them upright
function roundShape(top: number, bottom: number, height: number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(top, bottom, height, 48);
  const { uv } = geometry.attributes;
  const around = (2 * Math.PI * bottom) / TILE;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(around)), uv.getY(i) * (height / TILE));
  return geometry;
}

function buildLabyrinth(source: string): void {
  for (const wall of labyrinth.children as THREE.Mesh[]) {
    wall.geometry.dispose();
    for (const look of looks.filter((look) => look.mesh === wall)) {
      look.classic.dispose();
      look.modern.dispose();
      looks.splice(looks.indexOf(look), 1);
    }
  }
  labyrinth.clear();
  if (!source) return;
  for (const shape of flatten(parseIv(source))) {
    if (shape.kind === "text") continue;
    const geometry =
      shape.kind === "cube" ? wallBox(shape.width, shape.height, shape.depth)
      : roundShape(shape.kind === "cone" ? 0 : shape.radius, shape.radius, shape.height);
    // a textured wall shows the picture in its own colors
    const map = shape.texture ? texture(shape.texture) : null;
    const color = map ? new THREE.Color(0xffffff) : new THREE.Color().setRGB(...shape.color, THREE.SRGBColorSpace);
    const classic = new THREE.MeshLambertMaterial({ color, map });
    const mesh = new THREE.Mesh(geometry, classic);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.fromArray(shape.matrix);
    mesh.castShadow = mesh.receiveShadow = true;
    looks.push({ mesh, classic, modern: new THREE.MeshStandardMaterial({ color, map, roughness: 0.75 }) });
    labyrinth.add(mesh);
  }
}

// The ball, and a flag that marks it while it lies on the floor
function part(geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const classic = new THREE.MeshLambertMaterial({ color });
  const mesh = new THREE.Mesh(geometry, classic);
  mesh.castShadow = true;
  looks.push({ mesh, classic, modern: new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.2 }) });
  return mesh;
}
const ball = part(new THREE.SphereGeometry(BALL_RADIUS, 32, 16), 0x2040ff);
const pole = part(new THREE.CylinderGeometry(0.6, 0.6, 40, 12).rotateX(Math.PI / 2), 0xcccccc);
pole.position.z = 30;
const pennant = part(new THREE.BoxGeometry(14, 1, 9), 0xe02020);
pennant.position.set(7, 0, 45);
const flag = new THREE.Group().add(pole, pennant);
scene.add(ball, flag);

// The target of the searches, a red mark on the floor
const disc = part(new THREE.CylinderGeometry(14, 14, 2, 40).rotateX(Math.PI / 2), 0xe02020);
const dot = part(new THREE.CylinderGeometry(5, 5, 2.4, 24).rotateX(Math.PI / 2), 0xffffff);
const mark = new THREE.Group().add(disc, dot);
scene.add(mark);

// The way of the last search
const TRAIL_POINTS = 20000;
const trailPoints = new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 3), 3);
const trail = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", trailPoints), new THREE.LineBasicMaterial({ color: 0xff8c1a }));
trail.frustumCulled = false;
let trailLength = 0;
scene.add(trail);

function record(always = false): void {
  const last = trailLength - 1;
  if (!always && Math.hypot(robot.x - trailPoints.getX(last), robot.y - trailPoints.getY(last)) < 4) return;
  if (trailLength === TRAIL_POINTS) return;
  trailPoints.setXYZ(trailLength++, robot.x, robot.y, 1);
  trailPoints.needsUpdate = true;
  trail.geometry.setDrawRange(0, trailLength);
}

function clearTrail(): void {
  trailLength = 0;
  trail.geometry.setDrawRange(0, 0);
}

// Ring in which the arm reaches the ball, shown after a refused grip
const ring = new THREE.Mesh(
  new THREE.RingGeometry(REACH_MIN, REACH_MAX, 72),
  new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.28, depthWrite: false }),
);
ring.position.z = 0.4;
scene.add(ring);
let notice = "";
let noticeEnd = 0;

const algorithm = $<HTMLSelectElement>("algorithm");
const exampleSelect = $<HTMLSelectElement>("example");
for (const { name } of EXAMPLES) exampleSelect.add(new Option(name, name));

// Starts the chosen search, or stops the running one
function searchButton(): void {
  if (robot.search) return stopSearch(robot);
  runSearch();
}

function runSearch(): string | null {
  const refused = grab((robot) => startSearch(robot, algorithm.value as Algorithm));
  if (refused || !robot.search) return refused;
  output.log(`Search ${algorithm.value} runs`);
  clearTrail();
  record(true);
  return null;
}

// An arrow that stays pressed while the robot drives, see "Latch arrows"
let latched: string | null = null;

function grab(action: (robot: Robot) => string | null): string | null {
  latched = null; // the robot must not drive off after the arm has finished
  const refused = action(robot);
  notice = refused ?? "";
  noticeEnd = refused ? performance.now() + 3000 : 0;
  if (refused) output.log(refused);
  return refused;
}

function place(): void {
  const marks: Record<string, Mat4> = {};
  flatten(bart, pose(robot), placement(robot), marks).forEach((shape, i) => {
    let matrix = shape.matrix;
    if (shape.kind === "cube") matrix = multiply(matrix, scaling(shape.width, shape.height, shape.depth));
    if (shape.kind === "cylinder") matrix = multiply(matrix, scaling(shape.radius, shape.height, shape.radius));
    if (shape.kind === "text") matrix = multiply(matrix, translation(0, 0, 0.1));
    meshes[i].matrix.fromArray(matrix);
  });
  if (robot.carrying) {
    const held = multiply(marks.TOOL_SYSTEM, translation(0, 0, BALL_RADIUS));
    ball.position.set(held[12], held[13], held[14]);
  } else ball.position.set(robot.ball.x, robot.ball.y, BALL_RADIUS);
  mark.position.set(robot.target.x, robot.target.y, 1);
  flag.position.set(robot.ball.x, robot.ball.y, 0);
  flag.visible = !robot.carrying && !robot.task;
  ring.position.x = robot.x;
  ring.position.y = robot.y;
  ring.visible = performance.now() < noticeEnd && /out of reach|cannot reach/.test(notice) && !robot.carrying;
}

// The overview camera follows the robot without changing its angle
let followX = robot.x;
let followY = robot.y;

function camera(): THREE.PerspectiveCamera {
  const step = new THREE.Vector3(robot.x - followX, robot.y - followY, 0);
  if (robot.search && robot.walls.length) step.set(0, 0, 0); // the labyrinth stays in view while it is searched
  overview.position.add(step);
  controls.target.add(step);
  followX = robot.x;
  followY = robot.y;
  if (!robotView) return overview;
  const height = 70 + lift(robot);
  eye.position.set(robot.x, robot.y, height);
  eye.lookAt(robot.x + 100 * Math.cos(robot.heading), robot.y + 100 * Math.sin(robot.heading), height);
  return eye;
}

function status(): void {
  const degrees = (a: number): string => `${Math.round((a * 180) / Math.PI)}°`;
  const task = robot.task;
  const rows = {
    position: `${robot.x.toFixed(0)} / ${robot.y.toFixed(0)}`,
    heading: degrees(robot.heading),
    foot: robot.footMotion ?? (robot.foot > 4 ? "out" : "in"),
    tool: toolPosition(robot.joints, base(robot)).map((v) => v.toFixed(0)).join(" / "),
    arm: robot.homing || (task && task.next > task.gripAt) ? "going home" : task ? "gripping" : "ready",
    ballState: robot.carrying ? "carried" : grip(robot.ball, base(robot)) ? "in reach" : "out of reach",
    searchState: robot.search ? robot.search.algorithm : "off",
    notice: performance.now() < noticeEnd ? notice : "",
  };
  for (const [id, text] of Object.entries(rows)) if ($(id).textContent !== text) $(id).textContent = text;
  robot.joints.forEach((angle, i) => {
    $(`joint${i}`).textContent = `${i + 1}: ${degrees(angle)}`;
    $(`joint${i}`).setAttribute("aria-pressed", String(target === "joint" && joint === i));
  });
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-arrow]"))
    button.setAttribute("aria-pressed", String(latched === button.dataset.arrow));
  $("robot").setAttribute("aria-pressed", String(target === "robot"));
  $("camera").setAttribute("aria-pressed", String(robotView));
  $<HTMLButtonElement>("take").disabled = robot.carrying || isBusy(robot);
  $<HTMLButtonElement>("put").disabled = !robot.carrying || isBusy(robot);
  $("search").textContent = robot.search ? "Stop" : "Start";
  $("hint").textContent =
    robot.search ? "Space or Esc stops the search"
    : target === "robot" ? "Arrows drive and turn, 1–5 start a search"
    : target === "joint" ? `← → move joint ${joint + 1}`
    : "Press R for the robot or J for the joints";
}

function arrow(key: string): void {
  if (target === "robot") {
    if (key === "ArrowUp") drive(robot, 1);
    if (key === "ArrowDown") drive(robot, -1);
    if (key === "ArrowLeft") turn(robot, 1);
    if (key === "ArrowRight") turn(robot, -1);
  } else if (target === "joint") {
    if (key === "ArrowLeft") moveJoint(robot, joint, -1);
    if (key === "ArrowRight") moveJoint(robot, joint, 1);
  }
}

const latchBox = $<HTMLInputElement>("latch");
try {
  latchBox.checked = localStorage.getItem("bart.latch") === "1";
} catch {
  // storage is optional, the mode is off by default
}
latchBox.addEventListener("change", () => {
  latched = null;
  try {
    localStorage.setItem("bart.latch", latchBox.checked ? "1" : "0");
  } catch {
    // not saved, the mode still changes
  }
  latchBox.blur();
});

const latching = (): boolean => latchBox.checked && target === "robot";

// Latches an arrow, releases it, or changes over to another one
function latch(key: string): void {
  latched = latched === key ? null : key;
  if (latched) driveOn();
}

// Repeats the latched arrow and releases it in front of a wall
function driveOn(): void {
  if (!latched) return;
  const { x, y, heading } = robot;
  arrow(latched);
  if (!isBusy(robot) && robot.rest === 0 && robot.x === x && robot.y === y && robot.heading === heading) {
    latched = null;
    notice = "Stopped at a wall";
    noticeEnd = performance.now() + 3000;
  }
}
addEventListener("blur", () => (latched = null));

addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (event.target instanceof HTMLSelectElement) return; // the open list handles its own keys
  if (event.target instanceof HTMLInputElement && event.target.type !== "checkbox") return; // typing
  if (!$("editor").hidden) return;
  if (robot.search && (key === " " || key === "Escape")) stopSearch(robot);
  else if (latched && (key === " " || key === "Escape")) latched = null;
  else if (key.startsWith("Arrow") && latching()) {
    if (!event.repeat) latch(key);
  } else if (key.startsWith("Arrow")) {
    if (!event.repeat) hold(key); // the repeat follows the chosen speed, not the keyboard
  }
  else if (key === "m") target = null;
  else if (key === "r") target = "robot";
  else if (key === "j") target = "joint";
  else if (key >= "1" && key <= "5") {
    if (target === "joint") joint = Number(key) - 1;
    else if (target === "robot" && !event.repeat && !robot.search) {
      algorithm.value = algorithm.options[Number(key) - 1].value;
      searchButton();
    } else return;
  } else if (key === "x") grab(home);
  else if (key === "c") avoidBox.click();
  else if (key === "v") robotView = !robotView;
  else if (key === "l") {
    toggle("console", true);
    output.open("load "); // the original asked for the file here
  }
  else if (key === "t") grab(take);
  else if (key === "p") grab(putDown);
  else return;
  event.preventDefault();
});

// A held key or button moves once at once and repeats after a moment
const HOLD_DELAY = 250;
let held: { key: string; since: number } | null = null;

function hold(key: string): void {
  held = { key, since: performance.now() };
  arrow(key);
}

const release = (): void => void (held = null);
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-arrow]")) {
  button.addEventListener("pointerdown", () => {
    if (latching()) return latch(button.dataset.arrow!);
    hold(button.dataset.arrow!);
  });
}
for (const name of ["pointerup", "pointercancel", "blur"]) addEventListener(name, release);
addEventListener("keyup", (event) => {
  if (event.key === held?.key) release();
});

// Two speeds: one for the robot and one for its arm, both remembered
function speedChoice(id: string, key: string, apply: (speed: number) => void): HTMLSelectElement {
  const select = $<HTMLSelectElement>(id);
  try {
    const saved = localStorage.getItem(key);
    if ([...select.options].some((option) => option.value === saved)) select.value = saved!;
  } catch {
    // storage is optional, normal speed is the default
  }
  apply(Number(select.value));
  select.addEventListener("change", () => {
    apply(Number(select.value));
    try {
      localStorage.setItem(key, select.value);
    } catch {
      // not saved, the speed still changes
    }
    select.blur();
  });
  return select;
}
const speedSelect = speedChoice("speed", "bart.speed", (speed) => (robot.speed = speed));
const armSpeedSelect = speedChoice("armSpeed", "bart.armSpeed", (speed) => (robot.armSpeed = speed));
$("robot").addEventListener("click", () => (target = "robot"));
for (let i = 0; i < 5; i++) {
  $(`joint${i}`).addEventListener("click", () => {
    target = "joint";
    joint = i;
  });
}
$("home").addEventListener("click", () => grab(home));
const avoidBox = $<HTMLInputElement>("avoid");
try {
  avoidBox.checked = robot.avoid = localStorage.getItem("bart.avoid") === "1";
} catch {
  // storage is optional, the mode is off by default
}
avoidBox.addEventListener("change", () => {
  robot.avoid = avoidBox.checked;
  try {
    localStorage.setItem("bart.avoid", avoidBox.checked ? "1" : "0");
  } catch {
    // not saved, the mode still changes
  }
  avoidBox.blur();
});
$("take").addEventListener("click", () => grab(take));
$("put").addEventListener("click", () => grab(putDown));

// The ball and the target can be dragged over the floor, like the target dragger of the original
const ray = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
let dragging: { what: "ball" | "target"; x: number; y: number } | null = null; // x, y: offset to the pointer

function floorPoint(event: PointerEvent, camera: THREE.Camera): THREE.Vector3 | null {
  const box = canvas.getBoundingClientRect();
  const x = ((event.clientX - box.left) / box.width) * 2 - 1;
  const y = 1 - ((event.clientY - box.top) / box.height) * 2;
  ray.setFromCamera(new THREE.Vector2(x, y), camera);
  return ray.ray.intersectPlane(ground, new THREE.Vector3());
}

canvas.addEventListener(
  "pointerdown",
  (event) => {
    if (robotView || event.button !== 0) return;
    const point = floorPoint(event, overview);
    if (!point) return;
    const what =
      !robot.carrying && !robot.task && ray.intersectObjects([ball, pole, pennant]).length ? "ball"
      : !robot.search && ray.intersectObjects([disc, dot]).length ? "target"
      : null;
    if (!what) return;
    const from = what === "ball" ? robot.ball : robot.target;
    dragging = { what, x: from.x - point.x, y: from.y - point.y };
    controls.enabled = false; // before OrbitControls sees the event
    canvas.setPointerCapture(event.pointerId);
  },
  { capture: true },
);
canvas.addEventListener("pointermove", (event) => {
  if (!dragging) return;
  const point = floorPoint(event, overview);
  if (!point) return;
  const spot = { x: point.x + dragging.x, y: point.y + dragging.y };
  if (blocked(spot.x, spot.y, BALL_RADIUS, robot.walls)) return; // not into a wall
  if (dragging.what === "ball") robot.ball = spot;
  else robot.target = spot;
});
for (const name of ["pointerup", "pointercancel"]) canvas.addEventListener(name, () => (dragging = null));
$("camera").addEventListener("click", () => (robotView = !robotView));
// The overview as at the start: a labyrinth as a whole, the free robot from nearby
function frameView(): void {
  if (sourceOf(labySelect.value)) {
    overview.position.set(0, -1020, 1250);
    controls.target.set(0, -60, 0);
  } else {
    overview.position.set(robot.x + 270, robot.y - 190, 190);
    controls.target.set(robot.x, robot.y, 40);
  }
  followX = robot.x;
  followY = robot.y;
}
// Starts again, in the chosen labyrinth or on the free floor
function restart(): void {
  const source = sourceOf(labySelect.value) ?? "";
  robot = source ? enter(obstacles(source), chassis, avoidBox.checked) : createRobot(chassis, avoidBox.checked);
  robot.speed = Number(speedSelect.value);
  robot.armSpeed = Number(armSpeedSelect.value);
  frameView();
  dragging = null;
  latched = null;
  noticeEnd = 0;
  exampleSelect.value = "";
  clearTrail();
}
$("reset").addEventListener("click", restart);
// only the camera, B.A.R.T stays where it is
$("resetView").addEventListener("click", (event) => {
  robotView = false;
  frameView();
  (event.currentTarget as HTMLElement).blur();
});
labySelect.addEventListener("change", () => {
  buildLabyrinth(sourceOf(labySelect.value) ?? "");
  restart();
  applyLook();
  labySelect.blur(); // the arrow keys belong to the robot again
});

$("search").addEventListener("click", searchButton);
algorithm.addEventListener("change", () => algorithm.blur());

// Sets up a figure of chapter 7 and starts it
exampleSelect.addEventListener("change", () => {
  const example = EXAMPLES.find(({ name }) => name === exampleSelect.value);
  exampleSelect.blur();
  if (!example) return;
  labySelect.value = example.labyrinth;
  buildLabyrinth(LABYRINTHS[example.labyrinth]);
  restart();
  exampleSelect.value = example.name;
  applyLook();
  Object.assign(robot, { x: example.start.x, y: example.start.y, heading: example.heading, target: { ...example.target }, ball: { x: -420, y: -420 } });
  followX = robot.x;
  followY = robot.y;
  target = "robot";
  algorithm.value = example.algorithm;
  searchButton();
});

// Loads a labyrinth by name, "" is the free floor
function load(name: string): string | null {
  if (name && sourceOf(name) === undefined) return `There is no labyrinth ${name}`;
  labySelect.value = name;
  buildLabyrinth(sourceOf(name) ?? "");
  restart();
  applyLook();
  return null;
}

// What the terminal window and the console ask for. Returns a refusal.
function run(command: Command): string | null {
  switch (command.do) {
    case "robot":
      target = "robot";
      return null;
    case "joint":
      target = "joint";
      joint = command.joint;
      return null;
    case "search":
      if (robot.search) return "A search is already running";
      algorithm.value = command.algorithm;
      target = "robot";
      return runSearch();
    case "stop":
      stopSearch(robot);
      latched = null;
      return null;
    case "take":
      return grab(take);
    case "put":
      return grab(putDown);
    case "home":
      return grab(home);
    case "view":
      robotView = !robotView;
      return null;
    case "reset":
      restart();
      return null;
    case "load": {
      const missing = load(command.name);
      if (!missing) output.log(command.name ? `${command.name} loaded` : "Free floor");
      return missing;
    }
    case "list":
      output.log([...Object.keys(LABYRINTHS), ...Object.keys(own).sort()].join(" "));
      return null;
    case "status":
      output.log(`position ${robot.x.toFixed(0)} ${robot.y.toFixed(0)}, target ${robot.target.x.toFixed(0)} ${robot.target.y.toFixed(0)}, ${robot.carrying ? "carries the ball" : "no ball"}`);
      return null;
    case "speed": {
      const select = command.of === "drive" ? speedSelect : armSpeedSelect;
      select.value = String(command.value);
      select.dispatchEvent(new Event("change"));
      return null;
    }
    case "target":
      if (robot.search) return "Not while a search is running";
      if (blocked(command.x, command.y, 5, robot.walls)) return "That is inside a wall";
      robot.target = { x: command.x, y: command.y };
      return null;
    case "dark":
      darkMode = command.mode;
      try {
        localStorage.setItem(DARK_KEY, darkMode);
      } catch {
        // not saved, the look still changes
      }
      applyLook();
      output.log(`Dark mode ${command.mode}`);
      return null;
    case "exit":
      toggle("terminal", false); // the original ended the program here
      return null;
    default:
      return null;
  }
}

const output = consoleView($("console"), $("output"), $<HTMLInputElement>("command"), run, () => library.names());
const terminal = terminalView($<HTMLCanvasElement>("terminal"), run);

function toggle(id: "terminal" | "console", open = $(id).hidden): void {
  $(id).hidden = !open;
  $(`${id}Button`).setAttribute("aria-pressed", String(open));
}
$("terminalButton").addEventListener("click", (event) => {
  toggle("terminal");
  (event.currentTarget as HTMLElement).blur();
});
$("terminalSize").addEventListener("click", (event) => {
  doubleTerminal(!$("terminalFrame").classList.contains("big"));
  (event.currentTarget as HTMLElement).blur();
});
function doubleTerminal(big: boolean): void {
  $("terminalFrame").classList.toggle("big", big);
  $("terminalSize").setAttribute("aria-pressed", String(big));
  try {
    localStorage.setItem("bart.terminalBig", big ? "1" : "0");
  } catch {} // no storage, not remembered
}
doubleTerminal(localStorage.getItem("bart.terminalBig") === "1");
$("consoleButton").addEventListener("click", () => {
  toggle("console");
  if (!$("console").hidden) output.open();
});

const library: Library = {
  names: () => [...Object.keys(LABYRINTHS), ...Object.keys(own)],
  read: sourceOf,
  isOwn: (name) => Object.hasOwn(own, name),
  save(name, iv) {
    own[name] = iv;
    keep();
    if (labySelect.value === name) load(name); // the saved walls appear at once
  },
  remove(name) {
    const shown = labySelect.value === name;
    delete own[name];
    keep();
    if (shown) load("");
  },
  // names the terminal can type: laby, digits and +
  nextName() {
    let number = 11;
    while (sourceOf(`laby${number}`) !== undefined) number++;
    return `laby${number}`;
  },
};

function keep(): void {
  listLabyrinths();
  try {
    localStorage.setItem(OWN, JSON.stringify(own));
  } catch {
    output.log("The browser does not keep the labyrinth, export it");
  }
}

for (const name of Object.keys(TEXTURES)) $<HTMLSelectElement>("pieceTexture").add(new Option(name, name));
const editor = editorView($("editor"), library, (texture) => PLAN_COLORS[texture] ?? PLAN_COLORS[""], (name) => void load(name));
$("editorButton").addEventListener("click", (event) => {
  (event.currentTarget as HTMLElement).blur();
  stopSearch(robot);
  latched = null;
  editor.open(labySelect.value);
});

// Classic or modern look, each in light and dark
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const DARK_KEY = "bart.dark";
let darkMode = "auto"; // Application.Dark: on, off or as the system
try {
  darkMode = localStorage.getItem(DARK_KEY) ?? "auto";
} catch {
  // storage is optional
}
const modernBox = $<HTMLInputElement>("modern");
const STORAGE_KEY = "bart.modern";
try {
  modernBox.checked = localStorage.getItem(STORAGE_KEY) === "1";
} catch {
  // storage is optional, the classic look is the default
}

function applyLook(): void {
  const dark = darkMode === "on" || (darkMode !== "off" && systemDark.matches);
  document.documentElement.dataset.dark = dark ? "on" : "off";
  const modern = modernBox.checked;
  document.body.classList.toggle("modern", modern);
  const back = modern ? (dark ? 0x10131a : 0xe6ebf2) : dark ? 0x14181f : 0xbcd3ea;
  scene.background = new THREE.Color(back);
  // a labyrinth is seen from far away and needs a wider view and wider shadows
  const wide = labySelect.value !== "";
  scene.fog = modern ? new THREE.Fog(back, wide ? 1500 : 450, wide ? 3500 : 1300) : null;
  const reach = wide ? 700 : 160;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  sun.shadow.camera.updateProjectionMatrix();
  modernFloor.color.set(dark ? 0x252b36 : 0xcdd3dc);
  floor.material = modern ? modernFloor : classicFloor;
  grid.material.opacity = modern ? (dark ? 0.5 : 0.18) : 0.25;
  for (const look of looks) look.mesh.material = modern ? look.modern : look.classic;
  headlight.visible = ambient.visible = !modern;
  sky.visible = sun.visible = modern;
  sky.intensity = dark ? 1.1 : 1.6;
}

modernBox.addEventListener("change", () => {
  try {
    localStorage.setItem(STORAGE_KEY, modernBox.checked ? "1" : "0");
  } catch {
    // not saved, the look still changes
  }
  modernBox.blur();
  applyLook();
});
systemDark.addEventListener("change", applyLook);
applyLook();

// In the installed desktop app the Dock shows a stylized B.A.R.T
type Desktop = { app?: { dock: { setIcon(png: string): Promise<unknown> } } };
const claude = (window as { claude?: { use?: (name: string) => Promise<Desktop | null> } }).claude;
// window.claude can exist without use(), and the icon must never stop the app
if (typeof claude?.use === "function") {
  claude
    .use("desktop")
    .then((desktop) => desktop?.app?.dock.setIcon(drawIcon()))
    .catch(console.error);
}

// A timer that calls back every TICK_MS / speed, second is true for every other call
function timer(step: (second: boolean) => void): (elapsed: number, speed: number) => void {
  let pending = 0;
  let ticks = 0;
  return (elapsed, speed) => {
    pending = Math.min(pending + elapsed, 300);
    for (const length = TICK_MS / speed; pending >= length; pending -= length) step(++ticks % 2 === 0);
  };
}

let last = performance.now();
let time = last;

// A held arrow repeats with the timer of what it moves
function repeat(moved: "robot" | "joint", second: boolean): void {
  if (second && target === moved && held && !latched && time - held.since > HOLD_DELAY) arrow(held.key);
}

const driveTimer = timer((second) => {
  const searching = robot.search !== null;
  tickRobot(robot);
  if (searching) record(!robot.search);
  if (robot.message) {
    output.log(robot.message);
    notice = robot.message;
    noticeEnd = time + 8000;
    robot.message = null;
  }
  if (!latching()) latched = null;
  repeat("robot", second);
  if (second) driveOn();
});
const armTimer = timer((second) => {
  tickArm(robot);
  repeat("joint", second);
});

renderer.setAnimationLoop((now: number) => {
  const elapsed = now - last;
  last = time = now;
  armTimer(elapsed, robot.armSpeed);
  terminal.draw(elapsed);
  driveTimer(elapsed, robot.speed);
  const { clientWidth: width, clientHeight: height } = canvas;
  renderer.setPixelRatio(devicePixelRatio);
  if (canvas.width !== Math.floor(width * devicePixelRatio) || canvas.height !== Math.floor(height * devicePixelRatio))
    renderer.setSize(width, height, false);
  overview.aspect = eye.aspect = width / height;
  overview.updateProjectionMatrix();
  eye.updateProjectionMatrix();

  place();
  const active = camera();
  if (!robotView) controls.update();
  controls.enabled = !robotView && !dragging;
  headlight.position.copy(active.position);
  headlight.target.position.set(robot.x, robot.y, 30);
  sun.position.set(robot.x + 180, robot.y - 120, 320);
  sun.target.position.set(robot.x, robot.y, 0);
  status();
  renderer.render(scene, active);
});
