import fs from "node:fs";
const read = (x) => fs.readFileSync("dist/" + x, "utf8");
const data = (x, m = "image/webp") =>
  "data:" + m + ";base64," + fs.readFileSync("dist/" + x).toString("base64");
const asset = (ext) =>
  "assets/" + fs.readdirSync("dist/assets").find((x) => x.endsWith(ext));
const css = read(asset(".css")).replaceAll("/hero.webp", data("hero.webp"));
const js = read(asset(".js"))
  .replaceAll("/fox.svg", data("fox.svg", "image/svg+xml"))
  .replace(/<\/script/gi, "<\\/script");
const photos = Array.from({ length: 16 }, (_, i) => data(i + ".webp"));
const html = read("index.html")
  .replace(/<link [^>]+>/g, "")
  .replace(/<script[^>]*><\/script>/, "")
  .replace("</head>", () => "<style>" + css + "</style></head>")
  .replace(
    "</body>",
    () =>
      "<script>window.photos=" +
      JSON.stringify(photos) +
      '</script><script type="module">' +
      js +
      "</script></body>",
  );
fs.writeFileSync("../Fox-and-Flask.html", html);
