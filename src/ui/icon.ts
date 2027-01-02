// The icon of the desktop app: a stylized side view of B.A.R.T
export function drawIcon(): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;

  // rounded tile with the usual margin of Mac icons
  g.fillStyle = "#151a26";
  g.beginPath();
  g.roundRect(20, 20, 216, 216, 50);
  g.fill();

  const line = (color: string, width: number, ...points: [number, number][]): void => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.stroke();
  };
  const dot = (color: string, x: number, y: number, radius: number): void => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, radius, 0, 2 * Math.PI);
    g.fill();
  };

  // arm with its joints and the hanging tool
  const arm = "#e8ecf4";
  line(arm, 11, [122, 134], [122, 78]);
  line(arm, 11, [78, 93], [186, 60]);
  line(arm, 7, [78, 93], [122, 116]);
  line(arm, 6, [186, 60], [186, 98]);
  line(arm, 7, [176, 101], [196, 101]);
  for (const [x, y] of [[122, 78], [122, 116], [78, 93], [186, 60]]) dot("#5b86ff", x, y, 8);

  // body and wheels
  g.fillStyle = "#3b6cf6";
  g.beginPath();
  g.roundRect(52, 128, 152, 40, 12);
  g.fill();
  for (const [x, y, radius] of [[82, 164, 29], [178, 171, 22]]) {
    dot("#151a26", x, y, radius + 5);
    dot("#ff8a4c", x, y, radius);
    dot("#151a26", x, y, radius / 3);
  }

  g.fillStyle = "#ffffff";
  g.font = "bold 30px -apple-system, Helvetica, Arial, sans-serif";
  g.textAlign = "center";
  g.fillText("B.A.R.T", 128, 222);
  return canvas.toDataURL("image/png");
}
