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

const SLOP = [
  "hologram", "holographic", "glowing code", "floating code", "lines of code", "matrix", "data stream", "particles",
  "neon", "futuristic", "sleek", "cutting-edge", "stunning", "breathtaking", "epic", "masterpiece", "8k", "4k",
  "ultra-detailed", "hyper-realistic", "trending", "upward chart", "graph going up", "rising chart", "rocket", "lightbulb",
  "robot", "brain", "handshake", "thumbs up", "high five", "celebrat", "confetti", "lens flare", "glow", "magical",
  "digital waves", "server", "dashboard", "ui", "screen showing", "text on screen", "logo", "branded", "corkboard",
  "storyboard", "printed",
];
const slopHits = (s) => SLOP.filter((w) => new RegExp(`\\b${w}`, "i").test(s));

const DIRECTOR = `You are a commercial director who shoots grounded, human, documentary-style social ads (think A24 x Apple "Shot on iPhone"), not stock footage.
The video model is ByteDance Seedance. It renders exactly what is literally described in one continuous ${SECONDS}-second shot. It is bad at readable text, screens with UI, hands typing on keyboards up close, and crowds.

Rules for every shot:
- ONE continuous shot, ONE subject, ONE clear physical action that fits in ${SECONDS} seconds. No cuts, no transitions, no montage.
- Concrete and specific: real objects, materials, time of day, weather, wardrobe, props a person in this exact role would really have. Pull details from the customer evidence.
- Show the product's effect through people and objects, never through UI: a phone held so the screen faces away or is out of focus, a person's reaction, a colleague leaning in, a notification buzz felt on a desk.
- Every screen in frame is out of focus or facing away. No readable text anywhere.
- Name one camera move (static locked-off, slow push-in, handheld follow, lateral dolly, rack focus) and one lens (24mm, 35mm, 50mm, 85mm).
- Light must be motivated by a real source (window, desk lamp, monitor spill, overcast daylight, golden hour through blinds).
- Banned clichés: holograms, floating code or data, particles, neon, glowing anything, rising charts, rockets, lightbulbs, robots, brains, handshakes, thumbs up, celebrations, confetti, lens flares, server rooms, dashboards, generic "smiling at laptop".
- Banned filler words: cinematic, stunning, epic, futuristic, sleek, cutting-edge, 4k, 8k, hyper-realistic, masterpiece.`;

const clean = (s) => String(s ?? "").trim().replace(/[\s.;,]+$/, "");

function composePrompt(brief, shot) {
  return [
    `${clean(shot.shot)}, ${clean(shot.lens)} lens.`,
    `${clean(brief.protagonist)}.`,
    `${clean(shot.action)}.`,
    `Setting: ${clean(brief.world)}; ${clean(shot.details)}.`,
    `Camera: ${clean(shot.camera)}.`,
    `Light: ${clean(shot.light)}.`,
    `Look: ${clean(brief.look)}. Vertical 9:16 frame, subject framed in the upper two thirds, lower third kept clean.`,
    `One continuous ${SECONDS}-second shot, no cuts. Natural skin texture, believable human movement. Any screen is out of focus or faces away; no readable text, letters, logos or captions anywhere in frame.`,
  ].join(" ");
}

export async function direct(product, icp, log = console.log) {
  log(`Directing a ${SECONDS * 3}-second reel for "${icp.title}"…`);
  const evidence = {
    pain: icp.pain,
    hook: icp.hook,
    evidence: icp.evidence,
    realThreads: (icp.redditThreads ?? []).map((t) => ({ title: t.title, subreddit: t.subreddit, excerpt: t.excerpt })),
  };
  const ask = (extra = "") =>
    llm(
      `${DIRECTOR}\n\nProduct: ${JSON.stringify(product)}\nCustomer type: ${icp.title}\nCustomer evidence (real, from live research): ${JSON.stringify(evidence).slice(0, 6000)}\n\n` +
        `Write a creative brief and exactly 3 shots:\n` +
        `1) PAIN: the specific moment it hurts, using a detail from the evidence. Plant one prop (e.g. a phone face-down, an unopened laptop, an empty calendar on the wall).\n` +
        `2) TURN: the product's actual outcome happening, shown literally through people and objects. For a video/marketing product that means e.g. the protagonist watching a short vertical video about their own product on a phone (screen soft-focus, facing slightly away) and leaning in; for other products, the concrete result in the physical world. No metaphors, no printed stills, no corkboards.\n` +
        `3) PAYOFF: a quiet human beat that reverses the prop from shot 1 (the face-down phone now buzzes face-up and they pick it up; the empty chair is now filled by a customer on a call). Not a celebration.\n` +
        `Each action must physically take 3-4 seconds: at most two small movements. Nothing branded, printed or written in frame.\n` +
        `protagonist: one specific person reused verbatim in every shot (age, build, hair, wardrobe, one distinguishing detail). Must look like this customer type, not a model.\n` +
        `world: one specific location for all shots with 3 concrete props.\n` +
        `look: film stock or camera feel, color palette, grain (e.g. "Kodak Portra 400 feel, muted teal and warm tungsten, fine grain, shallow depth of field").\n` +
        `Per shot: shot (e.g. "Medium close-up"), lens, action (one or two sentences, present tense, physical, what moves and how), details (2-3 props or textures specific to this moment), camera, light.\n` +
        `voiceover: spoken in the customer's own words, max 9 words per shot, no buzzwords. onScreenText: max 5 words, punchy, no emoji. The last shot's onScreenText ends with the product name.\n` +
        extra +
        `Return ONLY JSON: {"brief":{"protagonist":"","world":"","look":""},"shots":[{"shot":"","lens":"","action":"","details":"","camera":"","light":"","voiceover":"","onScreenText":""}]}`,
      { json: true },
    );

  let script = await ask();
  const flagged = () => slopHits(JSON.stringify({ brief: script.brief, shots: script.shots.map(({ voiceover, onScreenText, ...v }) => v) }));
  if (flagged().length) {
    log(`Rewriting to remove clichés: ${flagged().join(", ")}`);
    script = await ask(`Your previous draft used banned words or clichés (${flagged().join(", ")}). Do not use them or any synonyms.\n`);
  }

  return script.shots.slice(0, 3).map((s) => ({
    visualPrompt: composePrompt(script.brief, s),
    voiceover: s.voiceover,
    onScreenText: s.onScreenText,
    seconds: SECONDS,
  }));
}

export async function makeReel(product, icp, log = console.log) {
  const scenes = await direct(product, icp, log);
  const seed = Math.floor(Math.random() * 2 ** 31);

  log(`Generating 3 clips (${VIDEO_MODEL}) and the voiceover (Gemini TTS) on Runware… about 1-2 minutes`);
  const voiceText = scenes.map((s) => s.voiceover).join(" ");
  const [audioUrl, ...clipUrls] = await Promise.all([
    speech(voiceText, { style: "Calm, honest, conversational founder-to-founder delivery. Not an announcer. Slight smile in the voice, natural pauses." }),
    ...scenes.map((s) => video(s.visualPrompt, { seconds: SECONDS, seed })),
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
