// The labyrinth editor: a plan seen from above, x to the right and y upwards
import { fromIv, piece, pick, snap, toIv, turned, wall, type Kind, type Piece } from "../core/editor.ts";

const VIEW = 1200; // world units across the shorter side

export interface Library {
  names(): string[];
  read(name: string): string | undefined;
  isOwn(name: string): boolean;
  save(name: string, iv: string): void;
  remove(name: string): void;
  nextName(): string;
}

type Tool = "select" | Kind;

export function editorView(root: HTMLElement, library: Library, colors: (texture: string) => string, show: (name: string) => void) {
  const $ = <T extends HTMLElement>(id: string): T => root.querySelector<T>(`#${id}`)!;
  const canvas = $<HTMLCanvasElement>("plan");
  const name = $<HTMLInputElement>("pieceName");
  const length = $<HTMLInputElement>("pieceLength");
  const radius = $<HTMLInputElement>("pieceRadius");
  const textureSelect = $<HTMLSelectElement>("pieceTexture");
  const note = $<HTMLElement>("editorNote");
  let pieces: Piece[] = [];
  let tool: Tool = "wall";
  let selected = -1;
  let drag: { x: number; y: number; offsetX: number; offsetY: number; moving: boolean } | null = null;
  let preview: Piece | null = null;

  function frame() {
    const scale = Math.min(canvas.clientWidth, canvas.clientHeight) / VIEW;
    return { scale, midX: canvas.clientWidth / 2, midY: canvas.clientHeight / 2 };
  }

  function world(event: PointerEvent): { x: number; y: number } {
    const box = canvas.getBoundingClientRect();
    const { scale, midX, midY } = frame();
    return { x: (event.clientX - box.left - midX) / scale, y: (midY - (event.clientY - box.top)) / scale };
  }

  function draw(): void {
    if (root.hidden) return;
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    const g = canvas.getContext("2d")!;
    const style = getComputedStyle(root);
    const { scale, midX, midY } = frame();
    g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    g.translate(midX, midY);
    g.scale(scale, -scale);
    g.lineWidth = 1 / scale;
    g.strokeStyle = style.getPropertyValue("--line");
    g.beginPath();
    for (let v = -600; v <= 600; v += 100) {
      g.moveTo(v, -600);
      g.lineTo(v, 600);
      g.moveTo(-600, v);
      g.lineTo(600, v);
    }
    g.stroke();
    // the robot starts as near to the middle as it fits
    g.setLineDash([6 / scale, 6 / scale]);
    g.beginPath();
    g.arc(0, 0, 75, 0, 2 * Math.PI);
    g.stroke();
    g.setLineDash([]);
    for (const p of preview ? [...pieces, preview] : pieces) {
      g.save();
      g.translate(p.x, p.y);
      g.fillStyle = colors(p.texture);
      g.strokeStyle = style.getPropertyValue(p === pieces[selected] ? "--accent" : "--ink");
      g.lineWidth = (p === pieces[selected] ? 3 : 1) / scale;
      g.beginPath();
      if (p.kind === "wall") {
        g.rotate(p.angle);
        g.rect(-p.length / 2, -p.width / 2, p.length, p.width);
      } else g.arc(0, 0, p.radius, 0, 2 * Math.PI);
      g.fill();
      g.stroke();
      if (p.kind === "cone") {
        g.beginPath();
        g.arc(0, 0, p.radius / 5, 0, 2 * Math.PI);
        g.stroke();
      }
      g.restore();
    }
  }

  // The fields show the selected piece
  function refresh(): void {
    const p = pieces[selected];
    length.disabled = p?.kind !== "wall";
    radius.disabled = !p || p.kind === "wall";
    length.value = p?.kind === "wall" ? String(Math.round(p.length)) : "";
    radius.value = p && p.kind !== "wall" ? String(Math.round(p.radius)) : "";
    if (p) textureSelect.value = p.texture;
    for (const id of ["turnLeft", "turnRight"]) $<HTMLButtonElement>(id).disabled = p?.kind !== "wall";
    $<HTMLButtonElement>("erase").disabled = !p;
    $<HTMLButtonElement>("pieceDelete").disabled = !library.isOwn(name.value.trim());
    for (const button of root.querySelectorAll<HTMLButtonElement>("[data-tool]"))
      button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
    draw();
  }

  function change(edit: (p: Piece) => Piece): void {
    if (!pieces[selected]) return;
    pieces[selected] = edit(pieces[selected]);
    refresh();
  }

  function erase(): void {
    if (selected >= 0) pieces.splice(selected, 1);
    selected = -1;
    refresh();
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    (document.activeElement as HTMLElement | null)?.blur();
    const at = world(event);
    const hit = pick(pieces, at.x, at.y);
    if (tool === "select") {
      selected = hit;
      const p = pieces[hit];
      if (p) drag = { ...at, offsetX: p.x - at.x, offsetY: p.y - at.y, moving: true };
    } else drag = { x: snap(at.x), y: snap(at.y), offsetX: 0, offsetY: 0, moving: false };
    refresh();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const at = world(event);
    if (drag.moving) change((p) => ({ ...p, x: snap(at.x + drag!.offsetX), y: snap(at.y + drag!.offsetY) }));
    else if (tool === "wall") {
      preview = wall(drag.x, drag.y, snap(at.x), snap(at.y), textureSelect.value);
      draw();
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (drag && !drag.moving && tool !== "select") {
      const at = world(event);
      const added =
        tool === "wall" ? wall(drag.x, drag.y, snap(at.x), snap(at.y), textureSelect.value)
        : piece(tool, drag.x, drag.y, textureSelect.value);
      if (added.kind !== "wall" || added.length >= 10) selected = pieces.push(added) - 1;
    }
    drag = preview = null;
    refresh();
  });
  canvas.addEventListener("pointercancel", () => (drag = preview = null));

  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-tool]"))
    button.addEventListener("click", () => {
      tool = button.dataset.tool as Tool;
      refresh();
    });
  $("turnLeft").addEventListener("click", () => change((p) => turned(p, Math.PI / 12)));
  $("turnRight").addEventListener("click", () => change((p) => turned(p, -Math.PI / 12)));
  $("erase").addEventListener("click", erase);
  length.addEventListener("change", () => change((p) => ({ ...p, length: Math.max(10, Number(length.value) || p.length) })));
  radius.addEventListener("change", () => change((p) => ({ ...p, radius: Math.max(5, Number(radius.value) || p.radius) })));
  textureSelect.addEventListener("change", () => {
    change((p) => ({ ...p, texture: textureSelect.value }));
    textureSelect.blur();
  });

  function load(from: string): void {
    const source = library.read(from);
    pieces = source ? fromIv(source) : [];
    // an original is not overwritten, its copy gets a free name
    name.value = library.isOwn(from) ? from : library.nextName();
    selected = -1;
    note.textContent = "";
    refresh();
  }

  function valid(): string | null {
    const wanted = name.value.trim();
    if (!/^[\w+-]{1,20}$/.test(wanted)) note.textContent = "A name has letters, digits, + - _";
    else if (library.read(wanted) !== undefined && !library.isOwn(wanted)) note.textContent = `${wanted} belongs to the original`;
    else return wanted;
    return null;
  }

  function save(): string | null {
    const wanted = valid();
    if (!wanted) return null;
    library.save(wanted, toIv(pieces));
    note.textContent = `${wanted} saved`;
    refresh();
    return wanted;
  }

  $("pieceNew").addEventListener("click", () => load(""));
  $("pieceSave").addEventListener("click", save);
  $("pieceUse").addEventListener("click", () => {
    const saved = save();
    if (!saved) return;
    root.hidden = true;
    show(saved);
  });
  $("pieceDelete").addEventListener("click", () => {
    const gone = name.value.trim();
    if (!library.isOwn(gone) || !confirm(`Delete ${gone}?`)) return;
    library.remove(gone);
    load("");
    note.textContent = `${gone} deleted`;
  });
  name.addEventListener("input", refresh);

  $("pieceExport").addEventListener("click", async () => {
    const filename = `${valid() ?? library.nextName()}.iv`;
    const data = toIv(pieces);
    type Downloads = { save(file: { filename: string; data: string }): Promise<unknown> };
    const claude = (window as { claude?: { use?: (name: string) => Promise<Downloads | null> } }).claude;
    try {
      const downloads = typeof claude?.use === "function" ? await claude.use("downloads") : null;
      if (downloads) await downloads.save({ filename, data });
      else {
        const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([data])), download: filename });
        link.click();
        URL.revokeObjectURL(link.href);
      }
    } catch {
      note.textContent = "Not exported";
    }
  });
  const file = $<HTMLInputElement>("pieceFile");
  $("pieceImport").addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const chosen = file.files?.[0];
    file.value = "";
    if (!chosen) return;
    try {
      pieces = fromIv(await chosen.text());
      name.value = library.nextName();
      selected = -1;
      note.textContent = `${chosen.name} imported`;
    } catch {
      note.textContent = `${chosen.name} is not a labyrinth`;
    }
    refresh();
  });
  $("editorClose").addEventListener("click", () => (root.hidden = true));

  addEventListener("keydown", (event) => {
    if (root.hidden || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    if (event.key === "Delete" || event.key === "Backspace") erase();
    else if (event.key === "ArrowLeft") change((p) => (p.kind === "wall" ? turned(p, Math.PI / 12) : p));
    else if (event.key === "ArrowRight") change((p) => (p.kind === "wall" ? turned(p, -Math.PI / 12) : p));
    else if (event.key === "Escape") root.hidden = true;
    else return;
    event.preventDefault();
  });
  addEventListener("resize", draw);

  return {
    open(current: string): void {
      root.hidden = false;
      load(current);
    },
  };
}
