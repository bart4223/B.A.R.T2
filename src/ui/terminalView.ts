// The terminal window of the original, drawn from its own Inventor files
import * as THREE from "three";
import terminalSource from "../../resources/terminal/terminal.iv";
import manualSource from "../../resources/terminal/screen_manual.iv";
import manualJointSource from "../../resources/terminal/screen_manual_joint.iv";
import autoRobotSource from "../../resources/terminal/screen_auto_robot.iv";
import autoJointSource from "../../resources/terminal/screen_auto_joint.iv";
import loadSource from "../../resources/terminal/screen_load.iv";
import metal from "../../resources/textures/metal_a.png";
import moonrock from "../../resources/textures/moonrock.png";
import oak from "../../resources/textures/oak.png";
import { parseIv, type IvNode } from "../core/iv.ts";
import { flatten, type Shape } from "../core/scene.ts";
import { createTerminal, press, report, type Layer } from "../core/terminal.ts";
import type { Command } from "../core/commands.ts";

const PARKED = 59; // Up_Screen and Down_Screen
const SPEED = 150; // Step_Move_Screen every Time_Move_Screen, per second
const HOLD = 400; // ms a key stays down

export function terminalView(canvas: HTMLCanvasElement, run: (command: Command) => string | null): { draw(elapsed: number): void } {
  const state = createTerminal();
  const root = parseIv(terminalSource);
  const named = new Map<string, IvNode[]>();

  function index(node: IvNode): void {
    // the original names the label of key 5 like that of key 1, a click on it typed 1
    if (node.type === "Text3" && node.fields.string?.[0] === "5") node.name = "NUMBER5_KEY";
    if (node.name) named.set(node.name, [...new Set([...(named.get(node.name) ?? []), node])]);
    node.children.forEach(index);
  }
  const screens: [string, string, number, Layer[]][] = [
    ["MANUAL_SCREEN", manualSource, PARKED, ["manual", "auto"]], // manual and auto share their screen
    ["MANUAL_JOINT_SCREEN", manualJointSource, -PARKED, ["manualJoint"]],
    ["AUTO_ROBOT_SCREEN", autoRobotSource, -PARKED, ["autoRobot"]],
    ["AUTO_JOINT_SCREEN", autoJointSource, -PARKED, ["autoJoint"]],
    ["LOAD_SCREEN", loadSource, -PARKED, ["load"]],
  ];
  index(root);
  for (const [name, source] of screens) {
    const screen = parseIv(source);
    index(screen);
    named.get(`${name}_SEP`)![0].children.push(...screen.children);
  }
  const heights = screens.map(([, , parked]) => parked);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-88, 88, 40, -40, 1, 500);
  camera.position.z = 200;
  const light = new THREE.DirectionalLight(0xffffff, 1.6);
  light.position.set(-0.4, 0.6, 1);
  scene.add(light, new THREE.AmbientLight(0xffffff, 1.4));

  let stale = true;
  const textures = new Map<string, THREE.Texture>();
  const images: Record<string, string> = { metal_a: metal, moonrock, oak };
  function texture(name: string): THREE.Texture {
    let map = textures.get(name);
    if (!map) {
      map = new THREE.TextureLoader().load(images[name], () => (stale = true));
      map.colorSpace = THREE.SRGBColorSpace;
      textures.set(name, map);
    }
    return map;
  }

  function write(text: string, size: number, color: THREE.Color): THREE.CanvasTexture {
    const image = document.createElement("canvas");
    image.width = 1024;
    image.height = 128;
    const g = image.getContext("2d")!;
    g.font = `bold 80px "Courier New", monospace`;
    g.textAlign = "center";
    g.fillStyle = `#${color.getHexString()}`;
    g.fillText(text, 512, 88, Math.min(1020, 51 * (80 / size))); // not wider than the news screen
    const map = new THREE.CanvasTexture(image);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }

  const box = new THREE.BoxGeometry(1, 1, 1);
  const round = new THREE.CylinderGeometry(1, 1, 1, 32);
  const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial | THREE.MeshBasicMaterial>[] = [];
  const written: string[] = [];

  function build(): void {
    const shapes = flatten(root);
    shapes.forEach((shape: Shape, i) => {
      const color = new THREE.Color().setRGB(...shape.color, THREE.SRGBColorSpace);
      let mesh = meshes[i];
      if (!mesh) {
        if (shape.kind === "text") {
          const plane = new THREE.PlaneGeometry(1, 0.125);
          plane.translate(0, 0.125 * (88 / 128 - 0.5), 0); // baseline at the origin
          mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
        } else mesh = new THREE.Mesh(shape.kind === "cube" ? box : round, new THREE.MeshLambertMaterial());
        mesh.matrixAutoUpdate = false;
        meshes[i] = mesh;
        scene.add(mesh);
      }
      mesh.userData.name = shape.name;
      mesh.matrix.fromArray(shape.matrix);
      if (shape.kind === "text") {
        const look = `${shape.text}|${shape.size}|${color.getHex()}`;
        if (written[i] !== look) {
          written[i] = look;
          (mesh.material as THREE.MeshBasicMaterial).map?.dispose();
          mesh.material.map = write(shape.text, shape.size, color);
          mesh.material.needsUpdate = true;
        }
        // 80 of the 1024 pixels are one font size
        const width = (shape.size * 1024) / 80;
        mesh.matrix.multiply(new THREE.Matrix4().makeScale(width, width, 1));
      } else {
        mesh.material.color.copy(color);
        const map = shape.texture ? texture(shape.texture) : null;
        if (mesh.material.map !== map) {
          mesh.material.map = map;
          mesh.material.needsUpdate = true;
        }
        const size = shape.kind === "cube" ? [shape.width, shape.height, shape.depth] : [shape.radius, shape.height, shape.radius];
        mesh.matrix.multiply(new THREE.Matrix4().makeScale(size[0], size[1], size[2]));
      }
    });
    for (const mesh of meshes) mesh.matrixWorldNeedsUpdate = true;
  }

  const set = (name: string, field: string, values: (number | string)[]): void => {
    for (const node of named.get(name) ?? []) if (field in node.fields) node.fields[field] = values;
  };

  // A pressed key sinks and turns green
  let release: (() => void) | null = null;
  let timer = 0;
  function sink(key: string): void {
    release?.();
    clearTimeout(timer);
    const color = (named.get(`${key}_COLOR`) ?? named.get(`${key.replace("_KEY", "")}_KEYTYPE_COLOR`))?.[0];
    const move = named.get(`${key}_TRANS`)?.[0];
    const before = [color?.fields.rgb, move?.fields.translation];
    if (color) color.fields.rgb = [0, 1, 0];
    if (move) {
      const [x, y, z] = move.fields.translation as number[];
      move.fields.translation = [x, y, z - 1];
    }
    release = () => {
      if (color) color.fields.rgb = before[0]!;
      if (move) move.fields.translation = before[1]!;
      release = null;
      stale = true;
    };
    timer = window.setTimeout(release, HOLD);
    stale = true;
  }

  function news(): void {
    set("ALARM_LINE", "string", [state.alarm]);
    set("AKTION_LINE", "string", [state.action]);
    set("INFO_LINE", "string", [state.info]);
    stale = true;
  }

  const ray = new THREE.Raycaster();
  function keyAt(event: PointerEvent): string | null {
    const frame = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(((event.clientX - frame.left) / frame.width) * 2 - 1, 1 - ((event.clientY - frame.top) / frame.height) * 2);
    scene.updateMatrixWorld();
    ray.setFromCamera(pointer, camera);
    const name: string | undefined = ray.intersectObjects(meshes.filter((mesh) => mesh.geometry === box))[0]?.object.userData.name;
    return name && /_KEY$/.test(name) ? name : null;
  }

  // a screen that is moving takes no keys, as in the original
  const moving = (): boolean => screens.some(([, , parked, layers], i) => heights[i] !== (layers.includes(state.layer) ? 0 : parked));

  canvas.addEventListener("pointerdown", (event) => {
    if (moving()) return;
    const key = keyAt(event);
    if (!key) return;
    sink(key);
    const command = press(state, key);
    if (command) report(state, command, run(command));
    news();
  });
  canvas.addEventListener("pointermove", (event) => (canvas.style.cursor = keyAt(event) ? "pointer" : "default"));

  news();
  return {
    draw(elapsed: number): void {
      if (!canvas.clientWidth) return; // hidden
      screens.forEach(([name, , parked, layers], i) => {
        const goal = layers.includes(state.layer) ? 0 : parked;
        const step = (SPEED * elapsed) / 1000;
        const next = Math.abs(goal - heights[i]) <= step ? goal : heights[i] + Math.sign(goal - heights[i]) * step;
        if (next !== heights[i]) stale = true;
        heights[i] = next;
        set(`${name}_TRANS`, "translation", [0, next, -4]);
      });
      const width = Math.floor(canvas.clientWidth * devicePixelRatio);
      if (canvas.width !== width) {
        renderer.setPixelRatio(devicePixelRatio);
        renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
        stale = true;
      }
      if (!stale) return;
      stale = false;
      build();
      renderer.render(scene, camera);
    },
  };
}
