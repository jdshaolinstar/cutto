# CutTo

**Cut to: your customer.**

CutTo is a marketing video agent for founders. Give it your codebase or a product description. It researches who your customers are, then cuts a short video for each customer type, with voiceover and on-screen text.

Built at the Ship an Agent hackathon, San Francisco, December 15, 2026. Track: Runware + Glasser (proposed).

## How it works

1. **Read** the product from a codebase or description.
2. **Research** ideal customer profiles (ICPs) with live Glasser data.
3. **Write** a short script for each ICP.
4. **Generate** the visuals with Runware.
5. **Cut** the clips, voiceover and text into a reel.

## Status

Minimum demo works end to end: description in, 3 ICPs backed by live Glasser data, one reel per click.

- `src/research.mjs`: Runware Gemini proposes ICPs, Glasser verifies them (Apollo people counts, Reddit pain threads, Exa market answer), Gemini writes the final ICPs with evidence. About 35 s, about $0.01 on Glasser.
- `src/reel.mjs`: Gemini writes 3 scenes, Runware generates 3 Veo 3.1 Lite clips and a Gemini TTS voiceover in parallel. About 45 s, about $0.40 on Runware. If `ffmpeg` is installed, it also stitches one MP4 with captions; otherwise the page plays the clips in sequence with captions over the voiceover.
- `src/server.mjs` + `public/index.html`: the demo page.

## Run

```sh
npm start            # http://localhost:3000
```

`http://localhost:3000/?replay` reloads the last saved live run without new API calls (labelled as a replay on the page). Raw API responses are saved in `cache/runs/`.

## Start here

- [AGENTS.md](AGENTS.md): rules for coding agents
- [Event](shared-docs/EVENT.md): deadline, demo format, judging
- [Plan](shared-docs/PLAN.md): scope, task split, data shapes
- [Original idea](shared-docs/general%20idea.txt)

## Setup

Copy `.env.example` to `.env` and add your keys.
