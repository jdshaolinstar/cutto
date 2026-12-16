import "./env.mjs";
import { randomUUID } from "node:crypto";

const URL = "https://api.glasser.ai/mcp";
let nextId = 1;

async function rpc(method, params) {
  const res = await fetch(URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GLASSER_API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
  });
  let text = await res.text();
  if (text.startsWith("event:") || text.startsWith("data:")) {
    text = text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).join("");
  }
  const body = JSON.parse(text);
  if (body.error) throw new Error(`Glasser ${method}: ${JSON.stringify(body.error)}`);
  return body.result;
}

export async function tool(name, args = {}) {
  const result = await rpc("tools/call", { name, arguments: args });
  const content = result?.content ?? [];
  if (result?.structuredContent) return result.structuredContent;
  const txt = content.map((c) => c.text ?? "").join("");
  try {
    return JSON.parse(txt);
  } catch {
    if (result?.isError) throw new Error(`Glasser ${name}: ${txt}`);
    return txt;
  }
}

export const search = (args) => tool("search", args);
export const inspect = (args) => tool("inspect", args);
export const quote = (requests) => tool("quote", { requests });

export async function run({ provider, endpoint, input, task_id, endpoint_version }) {
  let r = await tool("run", { provider, endpoint, input, task_id, endpoint_version, idempotency_key: randomUUID() });
  while (r?.status === "QUEUED" || r?.status === "RUNNING") {
    await new Promise((s) => setTimeout(s, 2000));
    r = await tool("runs_get", { run_id: r.run_id ?? r.id });
  }
  return r;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [name, json] = process.argv.slice(2);
  console.log(JSON.stringify(await tool(name, json ? JSON.parse(json) : {}), null, 2));
}
