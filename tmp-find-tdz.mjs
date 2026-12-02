import * as esbuild from "esbuild";
import fs from "fs";

const code = fs.readFileSync("src/pages/LtcatWizard.tsx", "utf8");
const result = await esbuild.transform(code, {
  loader: "tsx",
  format: "esm",
  target: "es2020",
  jsx: "automatic",
});
const out = result.code;
const re = /\b(const|let)\s+it\b|\bit\s*=|function\s+it\b|\(it\)|\.map\(\s*it\s*=>/g;
let m;
const hits = [];
while ((m = re.exec(out))) {
  hits.push(out.slice(Math.max(0, m.index - 100), m.index + 120).replace(/\n/g, " "));
}
console.log("transformed it hits:", hits.length);
hits.forEach((h, i) => console.log(i, h));

// Also minify to see if any binding becomes `it` near TDZ-prone patterns
const mini = await esbuild.transform(code, {
  loader: "tsx",
  format: "esm",
  target: "es2020",
  jsx: "automatic",
  minifyIdentifiers: true,
  minifySyntax: true,
});
fs.writeFileSync("tmp-ltcat-mini.js", mini.code);
console.log("mini length", mini.code.length);
const idx = mini.code.indexOf("before initialization");
console.log("has phrase", idx);
