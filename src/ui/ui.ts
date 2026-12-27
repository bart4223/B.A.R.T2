import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import bartSource from "../../resources/bart.iv";
import floorImage from "../../resources/bluerock.png";
import { parseIv } from "../core/iv.ts";
import { multiply, scaling, translation } from "../core/math.ts";
import { flatten, type Shape } from "../core/scene.ts";
import { TICK_MS, createRobot, drive, home, lift, moveJoint, placement, pose, tick, turn } from "../core/robot.ts";

const bart = parseIv(bartSource);
let robot = createRobot();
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
scene.add(headlight, headlight.target, new THREE.AmbientLight(0xffffff, 0.9));

const floorTexture = new THREE.TextureLoader().load(floorImage);
floorTexture.colorSpace = THREE.SRGBColorSpace;
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(1500, 1500),
  new THREE.MeshLambertMaterial({ map: floorTexture, color: 0x00ff00 }),
);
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

function createMesh(shape: Shape): THREE.Mesh {
  const color = new THREE.Color().setRGB(...shape.color, THREE.SRGBColorSpace);
  const mesh =
    shape.kind === "text"
      ? label(shape.text, color)
      : new THREE.Mesh(shape.kind === "cube" ? box : cylinder, new THREE.MeshLambertMaterial({ color }));
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);
  return mesh;
}

const meshes = flatten(bart).map(createMesh);

function place(): void {
  flatten(bart, pose(robot), placement(robot)).forEach((shape, i) => {
    let matrix = shape.matrix;
    if (shape.kind === "cube") matrix = multiply(matrix, scaling(shape.width, shape.height, shape.depth));
    if (shape.kind === "cylinder") matrix = multiply(matrix, scaling(shape.radius, shape.height, shape.radius));
    if (shape.kind === "text") matrix = multiply(matrix, translation(0, 0, 0.1));
    meshes[i].matrix.fromArray(matrix);
  });
}

// The overview camera follows the robot without changing its angle
let followX = robot.x;
let followY = robot.y;

function camera(): THREE.PerspectiveCamera {
  const step = new THREE.Vector3(robot.x - followX, robot.y - followY, 0);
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
  $("status").textContent = [
    `Position ${robot.x.toFixed(0)} / ${robot.y.toFixed(0)}`,
    `Heading ${degrees(robot.heading)}`,
    `Foot ${robot.footMotion ?? (robot.foot > 4 ? "out" : "in")}`,
    robot.homing ? "Arm going home" : "",
  ].filter(Boolean).join("  ·  ");
  robot.joints.forEach((angle, i) => {
    $(`joint${i}`).textContent = `${i + 1}: ${degrees(angle)}`;
    $(`joint${i}`).setAttribute("aria-pressed", String(target === "joint" && joint === i));
  });
  $("robot").setAttribute("aria-pressed", String(target === "robot"));
  $("camera").setAttribute("aria-pressed", String(robotView));
  $("hint").textContent =
    target === "robot" ? "Arrow keys drive and turn the robot"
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

addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key.startsWith("Arrow")) arrow(key);
  else if (key === "m") target = null;
  else if (key === "r") target = "robot";
  else if (key === "j") target = "joint";
  else if (key >= "1" && key <= "5") {
    if (target !== "joint") return;
    joint = Number(key) - 1;
  } else if (key === "x") home(robot);
  else if (key === "v") robotView = !robotView;
  else return;
  event.preventDefault();
});

// On-screen buttons, held buttons repeat like a held key
let held = 0;
const release = (): void => clearInterval(held);
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-arrow]")) {
  button.addEventListener("pointerdown", () => {
    release();
    arrow(button.dataset.arrow!);
    held = window.setInterval(() => arrow(button.dataset.arrow!), 60);
  });
}
for (const name of ["pointerup", "pointercancel", "blur"]) addEventListener(name, release);
$("robot").addEventListener("click", () => (target = "robot"));
for (let i = 0; i < 5; i++) {
  $(`joint${i}`).addEventListener("click", () => {
    target = "joint";
    joint = i;
  });
}
$("home").addEventListener("click", () => home(robot));
$("camera").addEventListener("click", () => (robotView = !robotView));
$("reset").addEventListener("click", () => {
  robot = createRobot();
  overview.position.set(270, -190, 190);
  controls.target.set(0, 0, 40);
  followX = 0;
  followY = 0;
});

const dark = matchMedia("(prefers-color-scheme: dark)");
const background = (): void => {
  scene.background = new THREE.Color(dark.matches ? 0x14181f : 0xbcd3ea);
};
dark.addEventListener("change", background);
background();

let last = performance.now();
let pending = 0;
renderer.setAnimationLoop((now: number) => {
  pending = Math.min(pending + now - last, 300);
  last = now;
  for (; pending >= TICK_MS; pending -= TICK_MS) tick(robot);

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
  controls.enabled = !robotView;
  headlight.position.copy(active.position);
  headlight.target.position.set(robot.x, robot.y, 30);
  status();
  renderer.render(scene, active);
});
