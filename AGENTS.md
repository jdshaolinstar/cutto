# Instructions for coding agents

Two people, each with their own agent, share this repo. Read `shared-docs/EVENT.md` and `shared-docs/PLAN.md` before you start.

## Rules

- Never commit secrets. Keys go in `.env`, which is ignored. Never commit or quote `.docs-private/`.
- Check the task table in `shared-docs/PLAN.md`. Put your person's name on a task before starting it, and push that change.
- Stay in your own task's files. Ask before editing the other person's.
- The data shapes in `PLAN.md` are the contract between the two halves. Tell the other person before changing one.
- Make small commits. Run `git pull --rebase` before every push. Never force-push `main`.
- Glasser and Runware calls cost money. Check a Glasser endpoint's price with `inspect` before `run`, and save responses locally so you can reuse them while developing.
- The demo must use live Glasser calls, not mock data. Label any fallback data clearly.
- Prefer the simplest thing that can be demoed.

## Services

**Glasser** (company, people and market data)
- MCP server: `https://api.glasser.ai/mcp` (OAuth sign-in or API key)
- Flow: `search`, then `inspect`, then `run`
- Agent guide: https://glasser.ai/SKILL.md
- MCP setup per client: https://glasser.ai/docs/mcp-server

**Runware** (image and video generation)
- Docs: https://runware.ai/docs
