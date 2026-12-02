import fs from "fs";
const s = fs.readFileSync("dist/assets/index-BBFvoHRN.js", "utf8");
for (const needle of ["Cannot access", "before initialization", "psicossocial", "LtcatWizard"]) {
  const i = s.indexOf(needle);
  console.log(needle, i);
  if (i >= 0) console.log(s.slice(Math.max(0, i - 100), i + 150).replace(/\n/g, " "));
}

// Find TDZ-like patterns around const it= in minified code is hard.
// Look for sourceMappingURL
const mapIdx = s.lastIndexOf("sourceMappingURL=");
console.log("sourcemap", s.slice(mapIdx, mapIdx + 80));
