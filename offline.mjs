import fs from "node:fs";
const files = [
  "/",
  ...fs
    .readdirSync("dist", { recursive: true })
    .filter((f) => fs.statSync("dist/" + f).isFile() && f !== "sw.js")
    .map((f) => "/" + f),
];
fs.writeFileSync(
  "dist/sw.js",
  "const FILES=" +
    JSON.stringify(files) +
    ";\n" +
    fs
      .readFileSync("public/sw.js", "utf8")
      .replace("VERSION", String(Date.now())),
);
