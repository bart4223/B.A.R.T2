// Builds the single file dist/BART.html
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const result = await build({
  entryPoints: ["src/ui/ui.ts"],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  loader: { ".iv": "text", ".png": "dataurl" },
});
const script = result.outputFiles[0].text.replaceAll("</script", "<\\/script");
const page = readFileSync("src/ui/page.html", "utf8").replace("<!-- script -->", () => `<script>${script}</script>`);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/BART.html", page);
