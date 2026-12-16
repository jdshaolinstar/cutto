import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, basename } from "node:path";
import { llm } from "./runware.mjs";

const SKIP = new Set([".git", "node_modules", ".env", ".docs-private", "cache", "dist", "build", ".next", "out", "public/reels", ".venv", "__pycache__"]);
const DOC = /^(readme|about|overview|pitch|product|plan|agents)[^/]*\.(md|txt)$|\.md$/i;
const MANIFEST = new Set(["package.json", "pyproject.toml", "Cargo.toml", "go.mod", "app.json", "manifest.json"]);

function walk(root, dir = root, out = [], depth = 0) {
  if (depth > 4 || out.length > 400) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(root, full);
    if (SKIP.has(name) || SKIP.has(rel) || name.startsWith(".env")) continue;
    let st;
    try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) walk(root, full, out, depth + 1);
    else out.push({ rel, full, size: st.size });
  }
  return out;
}

export function readCodebase(root) {
  const files = walk(root);
  const picked = files
    .filter((f) => f.size < 200_000 && (MANIFEST.has(basename(f.rel)) || DOC.test(basename(f.rel))))
    .sort((a, b) => (/readme/i.test(a.rel) ? -1 : 0) - (/readme/i.test(b.rel) ? -1 : 0) || a.rel.split("/").length - b.rel.split("/").length)
    .slice(0, 12);
  let budget = 14000;
  const docs = [];
  for (const f of picked) {
    const text = readFileSync(f.full, "utf8").slice(0, Math.min(4000, budget));
    budget -= text.length;
    docs.push(`--- ${f.rel}\n${text}`);
    if (budget <= 0) break;
  }
  const tree = files.map((f) => f.rel).slice(0, 150).join("\n");
  return { tree, docs: docs.join("\n\n") };
}

export async function describeCodebase(root, log = console.log) {
  log(`Reading ${root}…`);
  const { tree, docs } = readCodebase(root);
  const description = await llm(
    `You are reading a software project to understand what product it is, so a marketer can find its customers.\n` +
      `File tree:\n${tree}\n\nKey files:\n${docs}\n\n` +
      `Write a plain product description in 3-4 sentences: what it is, what it does for the user, who it seems built for, and what makes it different. ` +
      `Describe the product, not the code. No hype words. Return only the description.`,
  );
  return description.trim();
}
