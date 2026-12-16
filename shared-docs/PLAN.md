# Plan

Everything here is a proposal until both teammates agree. Edit freely.

## Demo goal

Paste a product description, see ICPs found with live data, and play one finished reel made for one of them.

## Scope

**Must have**
- Text description as input
- 2 or 3 ICPs, using at least two Glasser data sources
- One short reel for one ICP, with voiceover and text

**If time allows**
- Read a codebase or dropped folder
- A reel for every ICP
- Run from a code editor through our own MCP server

## Tasks

| Task | Owner | Status |
|---|---|---|
| A. Product input and ICP research (Glasser) | both (shared machine) | done |
| B. Video, voiceover and final cut (Runware) | both (shared machine) | done |
| C. Simple page that shows ICPs and plays the reel | both (shared machine) | done |
| D. Slides and submission form | | todo |

A and B can run in parallel. B can start from a handwritten example of the data below.

## Data shapes

A produces this, and B consumes it:

```json
{
  "product": { "name": "", "summary": "" },
  "icps": [
    {
      "id": "icp-1",
      "title": "",
      "pain": "",
      "hook": "",
      "evidence": [{ "claim": "", "source": "" }]
    }
  ]
}
```

B produces this, and C displays it:

```json
{
  "icpId": "icp-1",
  "videoUrl": "",
  "scenes": [{ "visualPrompt": "", "voiceover": "", "onScreenText": "", "seconds": 5 }]
}
```

## To decide

Decided: track is Runware + Glasser. Node with no dependencies, one static page. Voiceover is Gemini 3.8 Flash TTS on Runware. Script writing is OpenAI GPT-5.4 on Runware. Video is Seedance 2.5 Flash on Runware (~$1.85 per 12 s reel at 720p).
