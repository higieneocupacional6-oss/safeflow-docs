import fs from "fs";
import path from "path";
import { SourceMapConsumer } from "source-map";

const chunk = "dist/assets/LtcatWizard-dgsUbhqH.js";
const code = fs.readFileSync(chunk, "utf8");
const mapPath = chunk + ".map";
console.log("has map", fs.existsSync(mapPath), "len", code.length);

// Find bindings literally named `it` in the chunk (unlikely if minified differently)
const re = /\b(?:const|let|var)\s+it\b|\bit=/g;
let m;
let n = 0;
while ((m = re.exec(code)) && n < 30) {
  console.log("hit", m.index, code.slice(m.index, m.index + 60));
  n++;
}

// Search for common TDZ pattern in rollup output: accessing binding in initializer
// Look at export and import structure at start of file
console.log("head:\n", code.slice(0, 1500));
console.log("\n---\ntail:\n", code.slice(-500));
