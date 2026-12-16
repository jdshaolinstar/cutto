import { mkdirSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { ROOT } from "./env.mjs";
import { llm, speech, video, VIDEO_MODEL } from "./runware.mjs";

const exec = promisify(execFile);
const REELS = join(ROOT, "public", "reels");
mkdirSync(REELS, { recursive: true });

const SECONDS = 4;

async function download(url, file) {
  const res = await fetch(url);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

async function hasFfmpeg() {
  try {
    await exec("ffmpeg", ["-version"]);
    return true;
  } catch {
    return false;
  }
}

async function stitch(id, clips, audio, scenes) {
  const out = join(REELS, `${id}.mp4`);
  const n = clips.length;
  const inputs = clips.flatMap((c) => ["-i", c]).concat(["-i", audio]);
  const esc = (s) => s.replace(/\\/g, "\\\\").replace(/'/g, "\u2019").replace(/:/g, "\\:").replace(/%/g, "\\%");
  const scaled = clips.map((_, i) => `[${i}:v]scale=720:1280,setsar=1,fps=24[v${i}]`).join(";");
  const concat = `${clips.map((_, i) => `[v${i}]`).join("")}concat=n=${n}:v=1:a=0[cat]`;
  const text = scenes
    .map(
      (s, i) =>
        `drawtext=text='${esc(s.onScreenText)}':fontcolor=white:fontsize=54:box=1:boxcolor=black@0.55:boxborderw=18:` +
        `x=(w-text_w)/2:y=h*0.72:enable='between(t,${i * SECONDS},${(i + 1) * SECONDS})'`,
    )
    .join(",");
  const tries = [`${scaled};${concat};[cat]${text}[out]`, `${scaled};${concat};[cat]null[out]`];
  for (const filter of tries) {
    try {
      await exec("ffmpeg", ["-y", ...inputs, "-filter_complex", filter, "-map", "[out]", "-map", `${n}:a`,
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", out]);
      return `/reels/${id}.mp4`;
    } catch (e) {
      console.error("[ffmpeg]", e.stderr?.toString().split("\n").slice(-4).join(" "));
    }
  }
  return null;
}

export async function makeReel(product, icp, log = console.log) {
  log(`Writing a ${SECONDS * 3}-second script for "${icp.title}"…`);
  const script = await llm(
    `Write a 12-second vertical video ad for this product, aimed at one customer type.\n` +
      `Product: ${JSON.stringify(product)}\nCustomer: ${JSON.stringify({ title: icp.title, pain: icp.pain, hook: icp.hook })}\n\n` +
      `Exactly 3 scenes of ${SECONDS} seconds: 1) the customer's pain, 2) the product solving it, 3) the payoff and call to action.\n` +
      `visualPrompt: a cinematic, photoreal shot description for a video model (no text, no logos, no UI screenshots, no readable words; describe setting, subject, action, camera, lighting).\n` +
      `onScreenText: max 5 words. voiceover: about 10 spoken words per scene, so the whole read fits in 12 seconds.\n` +
      `Return ONLY JSON: {"scenes":[{"visualPrompt":"","voiceover":"","onScreenText":"","seconds":${SECONDS}}]}`,
    { json: true },
  );
  const scenes = script.scenes.slice(0, 3).map((s) => ({ ...s, seconds: SECONDS }));

  log(`Generating 3 clips (${VIDEO_MODEL}) and the voiceover (Gemini TTS) on Runware… about 1-2 minutes`);
  const voiceText = scenes.map((s) => s.voiceover).join(" ");
  const [audioUrl, ...clipUrls] = await Promise.all([
    speech(voiceText),
    ...scenes.map((s) => video(`${s.visualPrompt} Vertical 9:16 social video, smooth camera motion.`, { seconds: SECONDS })),
  ]);
  const id = `${icp.id}-${Date.now()}`;
  const dir = join(REELS, id);
  mkdirSync(dir, { recursive: true });
  const clips = await Promise.all(clipUrls.map((u, i) => download(u, join(dir, `clip${i}.mp4`))));
  const audio = await download(audioUrl, join(dir, "voice.mp3"));
  scenes.forEach((s, i) => {
    s.sourceUrl = clipUrls[i];
    s.clipUrl = `/reels/${id}/clip${i}.mp4`;
  });

  let videoUrl = null;
  if (await hasFfmpeg()) {
    log("Cutting clips, voiceover and captions into one reel…");
    videoUrl = await stitch(id, clips, audio, scenes);
  }

  const result = { icpId: icp.id, videoUrl, audioUrl: `/reels/${id}/voice.mp3`, scenes };
  writeFileSync(join(REELS, `${icp.id}-latest.json`), JSON.stringify(result, null, 2));
  log(videoUrl ? `Reel ready: ${videoUrl}` : "Clips ready (playing in sequence in the browser).");
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const research = JSON.parse(await import("node:fs").then((fs) => fs.readFileSync(process.argv[2], "utf8")));
  const icp = research.icps.find((x) => x.id === (process.argv[3] ?? "icp-1"));
  console.log(JSON.stringify(await makeReel(research.product, icp), null, 2));
}
