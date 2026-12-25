import fs from "node:fs";
const files = [
  "/",
  ...fs
    .readdirSync("dist", { recursive: true })
    .filter((f) =>
      /^(?:index\.html|manifest\.webmanifest|[\w-]+\.(?:webp|png|svg)|assets\/[\w.-]+\.(?:js|css))$/.test(
        f,
      ),
    )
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
