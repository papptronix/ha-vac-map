import { build } from "esbuild";
import { readFileSync } from "node:fs";
const { version } = JSON.parse(readFileSync("package.json"));
const three = JSON.parse(readFileSync("node_modules/three/package.json")).version;
await build({
  entryPoints: ["src/card.js"], outfile: "dist/ha-vac-map.js", bundle: true, minify: true, format: "esm", target: "es2022", legalComments: "none",
  banner: { js: `/*! Vac Map ${version} | MIT License | github.com/papptronix/ha-vac-map | includes three.js ${three} (MIT, (c) 2010-2026 three.js authors) and Material Design Icons (Apache-2.0), full license texts: github.com/papptronix/ha-vac-map/blob/v${version}/THIRD_PARTY_LICENSES */` },
});
