import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const directory = resolve(process.env.BILLORA_EXPORT_DIR ?? "out");
const port = Number(process.env.PORT ?? 3000);
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"], [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"], [".txt", "text/plain; charset=utf-8"],
  [".svg", "image/svg+xml"], [".ico", "image/x-icon"], [".woff2", "font/woff2"], [".ttf", "font/ttf"],
  [".json", "application/json"],
]);

createServer(async (request, response) => {
  const fallback = async () => {
    response.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    response.end(await readFile(resolve(directory, "404.html")).catch(() => "Page not found"));
  };
  try {
    const url = new URL(request.url ?? "/", "http://localhost");
    const path = decodeURIComponent(url.pathname);
    if (basePath && path !== basePath && !path.startsWith(`${basePath}/`)) return await fallback();
    let file = resolve(directory, `.${path.slice(basePath.length) || "/"}`);
    if (file !== directory && !file.startsWith(directory + sep)) return await fallback();
    if ((await stat(file)).isDirectory()) file = resolve(file, "index.html");
    const data = await readFile(file);
    response.writeHead(200, { "Content-Type": contentTypes.get(extname(file)) ?? "application/octet-stream" });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch {
    await fallback();
  }
}).listen(port, "0.0.0.0", () => process.stdout.write(`Billora static export ready on port ${port}${basePath}/\n`));
