#!/usr/bin/env node
import { resolve } from "node:path";
import { existsSync, statSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { describeCodebase } from "./codebase.mjs";
import { research } from "./research.mjs";
import { makeReel } from "./reel.mjs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, v && !v.startsWith("--") ? 2 : 1);
  return v && !v.startsWith("--") ? v : true;
};
const icpFlag = flag("--icp");
const noReel = flag("--no-reel");
const descFlag = flag("--desc");
const target = args[0] ?? ".";

const c = { dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m`, red: (s) => `\x1b[38;5;203m${s}\x1b[0m`, blue: (s) => `\x1b[38;5;111m${s}\x1b[0m` };
const log = (m) => console.log(c.dim(m));

console.log(`\n${c.bold("Cut") + c.red(c.bold("To"))}  ${c.dim("cut to: your customer")}\n`);

let description = typeof descFlag === "string" ? descFlag : null;
if (!description) {
  const root = resolve(target);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    description = target;
  } else {
    description = await describeCodebase(root, log);
  }
}
console.log(`\n${c.bold("Product")}\n${description}\n`);

const r = await research(description, log);

console.log(`\n${c.bold(`Customers for ${r.product.name}`)}`);
r.icps.forEach((icp, i) => {
  console.log(`\n${c.red(`${i + 1}.`)} ${c.bold(icp.title)}${icp.people?.totalPeople ? c.dim(`  ${Number(icp.people.totalPeople).toLocaleString()} people on Apollo`) : ""}`);
  console.log(`   ${icp.pain}`);
  console.log(`   ${c.red(`"${icp.hook}"`)}`);
  for (const e of icp.evidence ?? []) console.log(c.dim(`   - ${e.claim}`) + `\n     ${c.blue(e.source)}`);
});
if (r.glasserTaskUrl) console.log(c.dim(`\nGlasser task: ${r.glasserTaskUrl}`));

if (noReel) process.exit(0);

let pick = Number(icpFlag);
if (!pick) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ans = await rl.question(`\nCut a reel for which customer? [1-${r.icps.length}, enter to skip] `);
  rl.close();
  pick = Number(ans.trim());
}
if (!pick || !r.icps[pick - 1]) process.exit(0);

const reel = await makeReel(r.product, r.icps[pick - 1], log);
console.log(`\n${c.bold("Reel")}`);
reel.scenes.forEach((s, i) => console.log(`${c.red(`${i + 1}.`)} ${c.bold(s.onScreenText)}  ${c.dim(s.voiceover)}`));
console.log(`\nWatch it: ${c.blue("http://localhost:3000/?replay")} ${c.dim("(npm start if the page isn't running)")}`);
if (reel.videoUrl) console.log(`MP4: ${c.blue(`public${reel.videoUrl}`)}`);
console.log();
