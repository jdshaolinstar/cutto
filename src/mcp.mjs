#!/usr/bin/env node
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { describeCodebase } from "./codebase.mjs";
import { research } from "./research.mjs";
import { makeReel } from "./reel.mjs";

const log = (m) => process.stderr.write(`[cutto] ${m}\n`);
const PAGE = process.env.CUTTO_PUBLIC_URL ?? "http://localhost:3000";
let last = null;

const TOOLS = [
  {
    name: "cutto_find_customers",
    description:
      "Find 3 ideal customer types for a product using live data (Glasser: Apollo people counts, Reddit threads, Exa market answer). " +
      "Pass `description` for a product description, or `path` to a project folder on the machine running CutTo. Takes ~30-60s, costs about $0.01.",
    inputSchema: {
      type: "object",
      properties: {
        description: { type: "string", description: "Product description." },
        path: { type: "string", description: "Project folder on the CutTo machine, e.g. '.' for the CutTo repo itself." },
      },
    },
  },
  {
    name: "cutto_cut_reel",
    description:
      "Cut a 12-second vertical video ad (3 Seedance clips + voiceover + captions, via Runware) for one customer type from the last cutto_find_customers run. " +
      "Takes ~2-3 minutes and costs about $2. Ask the user before calling.",
    inputSchema: {
      type: "object",
      properties: { icp: { type: "integer", description: "Customer number, 1-3." } },
      required: ["icp"],
    },
  },
];

async function call(name, args) {
  if (name === "cutto_find_customers") {
    const description = args.description ?? (await describeCodebase(resolve(args.path ?? process.cwd()), log));
    last = await research(description, log);
    const lines = [`Product: ${last.product.name} — ${description}`, ""];
    last.icps.forEach((icp, i) => {
      lines.push(`${i + 1}. ${icp.title}${icp.people?.totalPeople ? ` (${Number(icp.people.totalPeople).toLocaleString()} people on Apollo)` : ""}`);
      lines.push(`   Pain: ${icp.pain}`, `   Hook: "${icp.hook}"`);
      for (const e of icp.evidence ?? []) lines.push(`   - ${e.claim} [${e.source}]`);
    });
    if (last.glasserTaskUrl) lines.push("", `Glasser task: ${last.glasserTaskUrl}`);
    lines.push("", `Page: ${PAGE}/?replay`);
    return lines.join("\n");
  }
  if (name === "cutto_cut_reel") {
    if (!last) throw new Error("Run cutto_find_customers first.");
    const icp = last.icps[(args.icp ?? 1) - 1];
    if (!icp) throw new Error(`No customer #${args.icp}.`);
    const reel = await makeReel(last.product, icp, log);
    return [
      `Reel for ${icp.title}:`,
      ...reel.scenes.map((s, i) => `${i + 1}. [${s.onScreenText}] ${s.voiceover}`),
      "",
      `Watch: ${PAGE}/?replay`,
      reel.videoUrl ? `MP4: ${PAGE}${reel.videoUrl}` : "",
    ].join("\n");
  }
  throw new Error(`Unknown tool ${name}`);
}

export async function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined) return null;
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  try {
    if (method === "initialize") {
      return ok({ protocolVersion: params?.protocolVersion ?? "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "cutto", version: "0.1.0" } });
    }
    if (method === "tools/list") return ok({ tools: TOOLS });
    if (method === "ping") return ok({});
    if (method === "tools/call") {
      try {
        return ok({ content: [{ type: "text", text: await call(params.name, params.arguments ?? {}) }] });
      } catch (e) {
        return ok({ content: [{ type: "text", text: e.message }], isError: true });
      }
    }
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (e) {
    return { jsonrpc: "2.0", id, error: { code: -32603, message: e.message } };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  createInterface({ input: process.stdin }).on("line", async (line) => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    const res = await handle(msg);
    if (res) process.stdout.write(JSON.stringify(res) + "\n");
  });
}
