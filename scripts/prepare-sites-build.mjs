import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
await copyFile(".openai/hosting.json", "dist/.openai/hosting.json");

let html = await readFile("dist/index.html", "utf8");
const cssAsset = html.match(/href="([^"]+\.css)"/)?.[1]?.replace(/^\//, "");
const jsAsset = html.match(/src="([^"]+\.js)"/)?.[1]?.replace(/^\//, "");

if (cssAsset) {
  const css = await readFile(`dist/${cssAsset}`, "utf8");
  html = html.replace(/<link rel="stylesheet" crossorigin href="[^"]+">/, () => `<style>${css}</style>`);
}

if (jsAsset) {
  const js = await readFile(`dist/${jsAsset}`, "utf8");
  html = html.replace(/<script type="module" crossorigin src="[^"]+"><\/script>/, "");
  html = html.replace("</body>", () => `<script type="module">${js}</script>\n  </body>`);
}

await writeFile(
  "dist/server/index.js",
  `const html = ${JSON.stringify(html)};

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    return new Response(request.method === "HEAD" ? null : html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store"
      }
    });
  }
};
`
);
