import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { transformSync } from "esbuild";

const src = resolve(process.argv[2] || process.env.CK_GROUP_DIR || "../gustavooliveira-xxx/ck-group");
const out = resolve("public");
if (!existsSync(join(src, "marca", "ck-logo.svg"))) {
  console.error(`Repositório de marca da CK não encontrado em ${src}. Informe o caminho: npm run brand:sync -- <caminho>`);
  process.exit(1);
}

const copy = (from, to) => {
  const dest = join(out, to);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(src, from), dest);
  console.log(`${from} -> public/${to}`);
};

const stripSvg = (from, to) => {
  const svg = readFileSync(join(src, from), "utf8").replace(/<!--[\s\S]*?-->/g, "").replace(/<\?xml[^>]*\?>\s*/, "");
  const dest = join(out, to);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, svg.trim() + "\n");
  console.log(`${from} -> public/${to}`);
};

const stripJs = (from, to) => {
  const code = readFileSync(join(src, from), "utf8");
  const res = transformSync(code, { loader: "js", legalComments: "none", minifyWhitespace: true, minifySyntax: false, minifyIdentifiers: false, charset: "utf8" });
  const dest = join(out, to);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, res.code);
  console.log(`${from} -> public/${to}`);
};

stripSvg("marca/ck-logo.svg", "brand/ck-logo.svg");
copy("midia/logo-ck-origem-720.webp", "brand/logo-ck-origem.webp");
copy("midia/logo-ck-origem-360.webp", "brand/logo-ck-origem-360.webp");
copy("midia/logo-ck-origem-360.png", "brand/logo-ck-origem.png");
copy("midia/icone-ck-32.png", "brand/icone-ck-32.png");
copy("midia/icone-ck-180.png", "brand/icone-ck-180.png");
copy("midia/icone-ck-192.png", "brand/icone-ck-192.png");
copy("midia/icone-ck-512.png", "brand/icone-ck-512.png");
copy("fontes/space-grotesk.woff2", "fonts/space-grotesk.woff2");
copy("fontes/manrope.woff2", "fonts/manrope.woff2");
copy("fontes/russo-one.woff2", "fonts/russo-one.woff2");
stripJs("ck-vinheta.js", "brand/ck-vinheta.js");

const emblemaSrc = readFileSync(join(src, "ck-emblema.js"), "utf8");
const m = /window\.CK_EMBLEMA\s*=\s*(\{[\s\S]*?\});\s*window\.dispatchEvent/.exec(emblemaSrc);
if (!m) {
  console.error("Formato inesperado em ck-emblema.js");
  process.exit(1);
}
const data = JSON.parse(m[1]);
writeFileSync(join(out, "brand", "ck-emblema.json"), JSON.stringify({ layout: "pos:int16x3n,ao:u8,part:u8,normal:int8x3n,mat:u8;stride=12;index:u16", ...data }));
console.log("ck-emblema.js -> public/brand/ck-emblema.json");
