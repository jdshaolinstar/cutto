import "./env.mjs";
import { randomUUID } from "node:crypto";

const URL = "https://api.runware.ai/v1";
export const TEXT_MODEL = process.env.CUTTO_TEXT_MODEL ?? "openai:gpt@5.4";
export const VIDEO_MODEL = process.env.CUTTO_VIDEO_MODEL ?? "bytedance:seedance@2.5-flash";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(tasks) {
  const res = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RUNWARE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(tasks),
  });
  const body = await res.json();
  if (body.errors?.length) throw new Error(`Runware: ${JSON.stringify(body.errors)}`);
  return body.data ?? [];
}

export async function runTask(task, { timeoutMs = 300000 } = {}) {
  const taskUUID = randomUUID();
  const [first] = await post([{ ...task, taskUUID, deliveryMethod: "async" }]);
  if (first && first.status !== "processing" && (first.videoURL || first.audioURL || first.text || first.imageURL)) return first;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await sleep(3000);
    const data = await post([{ taskType: "getResponse", taskUUID }]);
    const done = data.find((d) => d.taskUUID === taskUUID && d.status === "success");
    if (done) return done;
    const failed = data.find((d) => d.taskUUID === taskUUID && d.status === "error");
    if (failed) throw new Error(`Runware task failed: ${JSON.stringify(failed)}`);
  }
  throw new Error(`Runware task ${task.taskType} timed out`);
}

export async function llm(prompt, { json = false } = {}) {
  const r = await runTask({
    taskType: "textInference",
    model: TEXT_MODEL,
    messages: [{ role: "user", content: prompt }],
  });
  const text = r.text ?? "";
  if (!json) return text;
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = m ? m[1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(raw);
}

export async function speech(text, { voice = "Puck", style = "Confident, warm, upbeat product-ad narration with natural pacing." } = {}) {
  const r = await runTask({
    taskType: "audioInference",
    model: "google:gemini@3.8-flash-tts",
    speech: { text, voice },
    settings: { style },
  });
  return r.audioURL;
}

export async function video(prompt, { seconds = 4, portrait = true, seed } = {}) {
  const veo = VIDEO_MODEL.startsWith("google:veo");
  const r = await runTask(
    {
      taskType: "videoInference",
      model: VIDEO_MODEL,
      positivePrompt: prompt,
      width: portrait ? 720 : 1280,
      height: portrait ? 1280 : 720,
      duration: seconds,
      ...(seed != null ? { seed } : {}),
      ...(veo ? { providerSettings: { google: { generateAudio: false } } } : { settings: { audio: false } }),
    },
    { timeoutMs: 400000 },
  );
  return r.videoURL;
}
