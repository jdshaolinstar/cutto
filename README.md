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

## From the terminal

Point it at any project folder. It reads the README, docs and manifests, works out what the product is, then runs the same research and reel.

```sh
npm run cutto -- .                 # this repo: CutTo makes an ad for itself
npm run cutto -- ../my-app --icp 1 # skip the prompt, cut a reel for customer 1
npm run cutto -- . --no-reel       # research only
npm run cutto -- "A habit tracker for nurses on night shifts"
```

Reels show up at `http://localhost:3000/?replay` while `npm start` is running.

## As an MCP server

Remote (temporary, while our laptop is up): `https://1a59-192-195-80-44.ngrok-free.app/mcp`
Local fallback: `http://localhost:3000/mcp` (after `npm start`), or stdio with `node src/mcp.mjs`.

Two tools:

- `cutto_find_customers` (`path` or `description`): live customer research, about $0.01
- `cutto_cut_reel` (`icp`): cuts the reel, about $2

This repo ships `.cursor/mcp.json` with `cutto` (the ngrok URL) and `cutto-local` (localhost). In Cursor, enable one and ask: "Find customers for this repo with CutTo, then cut a reel for #1." For other clients:

```json
{ "mcpServers": { "cutto": { "url": "https://1a59-192-195-80-44.ngrok-free.app/mcp" } } }
```

## Code

| File | What it does |
|---|---|
| `src/research.mjs` | Customer research: GPT-5.4 + Glasser (Apollo, Reddit, Exa) |
| `src/reel.mjs` | Shot directing, cliché filter, video and voice generation, optional ffmpeg stitch |
| `src/codebase.mjs` | Reads a project folder and writes the product description |
| `src/cli.mjs` | Terminal command |
| `src/mcp.mjs` | MCP server |
| `src/glasser.mjs` | Glasser MCP client (search, inspect, run) |
| `src/runware.mjs` | Runware client (text, video, speech) |
| `src/server.mjs` | Local server and streaming API for the page |
| `public/index.html` | The demo page and player |

## Docs

- [AGENTS.md](AGENTS.md): rules for coding agents
- [Event](shared-docs/EVENT.md): deadline, demo format, judging
- [Plan](shared-docs/PLAN.md): scope, tasks, data shapes
- [Original idea](shared-docs/general%20idea.txt)
