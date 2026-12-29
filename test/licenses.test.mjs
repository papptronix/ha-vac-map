// What the built card contains of others goes with their license texts: a three.js that changes its own is noticed here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the licenses of what is bundled stand in the repository, and the card's first line leads there", () => {
  const all = read("THIRD_PARTY_LICENSES"), { version } = JSON.parse(read("package.json"));
  assert.ok(all.includes(read("node_modules/three/LICENSE").trim()), "three.js's own text, word for word");
  assert.match(all, /Apache License\s+Version 2\.0, January 2004/); assert.match(all, /END OF TERMS AND CONDITIONS/);
  const first = read("dist/ha-vac-map.js").split("\n")[0];
  assert.ok(first.startsWith(`/*! Vac Map ${version} | MIT License`) && first.includes(`/v${version}/THIRD_PARTY_LICENSES`), first);
});
