# CutTo

**Cut to: your customer.**

Paste a product description. CutTo finds who actually buys it using live data, then cuts a short vertical video ad for each customer type, with voiceover and captions.

Built at the Ship an Agent hackathon, San Francisco, December 15, 2026. Track: **Runware + Glasser**.

**Live demo (temporary, runs on our laptop during the event):** https://1a59-192-195-80-44.ngrok-free.app/
Saved run, no API calls: https://1a59-192-195-80-44.ngrok-free.app/?replay

## How it works

1. **Guess** 3 customer types from the description (GPT-5.4 on Runware).
2. **Check** each one with live data through Glasser:
   - Apollo people search: how many real people hold those job titles
   - Reddit search: threads where they describe the problem
   - Exa answer: a short market read with citations
3. **Write up** each customer type: pain, hook, and evidence you can click through.
4. **Direct** a 12-second reel for the one you pick: one specific person, one location, three shots (pain, turn, payoff). Shot prompts are built from structured fields and checked for AI clichés before they go out.
5. **Generate** three Seedance 2.5 Flash clips and a Gemini TTS voiceover on Runware, in parallel.
6. **Play** the clips in sequence with captions over the voiceover, with play/pause and stop. If `ffmpeg` is installed, it also stitches one MP4.

Research takes about 30 seconds and costs about a cent on Glasser. A reel takes about 2 minutes and costs about $2 on Runware.

## Run

Needs Node 18+. No dependencies.

```sh
cp .env.example .env   # add GLASSER_API_KEY and RUNWARE_API_KEY
npm start              # http://localhost:3000
```

- `http://localhost:3000/?replay` reloads the last saved live run with no new API calls. The page says it's a replay.
- Swap models with `CUTTO_TEXT_MODEL` and `CUTTO_VIDEO_MODEL` in `.env` (Runware model ids, e.g. `openai:gpt@5.4-mini`, `bytedance:seedance@2.0-mini`).
- Raw API responses are saved to `cache/runs/`, generated media to `public/reels/`. Both are git-ignored.

## Code

| File | What it does |
|---|---|
| `src/research.mjs` | Customer research: GPT-5.4 + Glasser (Apollo, Reddit, Exa) |
| `src/reel.mjs` | Shot directing, cliché filter, video and voice generation, optional ffmpeg stitch |
| `src/glasser.mjs` | Glasser MCP client (search, inspect, run) |
| `src/runware.mjs` | Runware client (text, video, speech) |
| `src/server.mjs` | Local server and streaming API for the page |
| `public/index.html` | The demo page and player |

## Docs

- [AGENTS.md](AGENTS.md): rules for coding agents
- [Event](shared-docs/EVENT.md): deadline, demo format, judging
- [Plan](shared-docs/PLAN.md): scope, tasks, data shapes
- [Original idea](shared-docs/general%20idea.txt)
