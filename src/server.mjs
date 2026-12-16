import http from "node:http";
import { createReadStream } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { ROOT } from "./env.mjs";
import { research } from "./research.mjs";
import { makeReel } from "./reel.mjs";
import { handle } from "./mcp.mjs";

const PUBLIC = join(ROOT, "public");
const PORT = process.env.PORT ?? 3000;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".mp4": "video/mp4", ".mp3": "audio/mpeg" };

async function readJson(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  return JSON.parse(body || "{}");
}

async function stream(res, work) {
  res.writeHead(200, { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" });
  const send = (obj) => res.write(JSON.stringify(obj) + "\n");
  try {
    const data = await work((msg) => {
      console.log(msg);
      send({ type: "log", msg });
    });
    send({ type: "result", data });
  } catch (e) {
    console.error(e);
    send({ type: "error", msg: e.message });
  }
  res.end();
}

http
  .createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/api/research") {
      const { description } = await readJson(req);
      return stream(res, (log) => research(description, log));
    }
    if (req.method === "POST" && req.url === "/api/reel") {
      const { product, icp } = await readJson(req);
      return stream(res, (log) => makeReel(product, icp, log));
    }
    if (req.url.split("?")[0] === "/mcp") {
      if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
      const body = await readJson(req);
      const replies = (await Promise.all((Array.isArray(body) ? body : [body]).map(handle))).filter(Boolean);
      if (!replies.length) return res.writeHead(202).end();
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(Array.isArray(body) ? replies : replies[0]));
    }
    if (req.method === "GET" && req.url === "/api/replay") {
      const runs = join(ROOT, "cache", "runs");
      const latest = (await readdir(runs)).filter((f) => f.endsWith("_research_result.json")).sort().pop();
      const reels = join(PUBLIC, "reels");
      const reelFiles = (await Promise.all(
        (await readdir(reels)).filter((f) => f.endsWith("-latest.json")).map(async (f) => ({ f, t: (await stat(join(reels, f))).mtimeMs })),
      )).sort((a, b) => b.t - a.t).map((x) => x.f);
      const data = {
        research: latest ? JSON.parse(await readFile(join(runs, latest), "utf8")) : null,
        reels: await Promise.all(reelFiles.map(async (f) => JSON.parse(await readFile(join(reels, f), "utf8")))),
      };
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(data));
    }
    const path = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
    const file = join(PUBLIC, path === "/" ? "index.html" : path);
    try {
      const info = await stat(file);
      if (!info.isFile()) throw new Error("not a file");
      const { size } = info;
      const type = TYPES[extname(file)] ?? "application/octet-stream";
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (start > end || start >= size) return res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
        res.writeHead(206, { "Content-Type": type, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes" });
        return createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes" });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404).end("Not found");
    }
  })
  .listen(PORT, () => console.log(`CutTo running at http://localhost:${PORT}`));
