---
paths:
  - "app/public/.well-known/**"
  - "app/public/docs/**"
  - "app/src/components/agent/**"
  - "workers/r2-proxy/src/**"
  - "workers/r2-proxy/wrangler.toml"
---
<!--
Claude-only layer: Codex reads AGENTS.md, never this file. Tuned for Claude Opus 5.5 / Sonnet 5.5;
loads only when Claude reads or edits a matching file.
-->

# Public agent-discovery files

The files under `app/public/.well-known/` and `app/public/docs/api/` are hand-written descriptions of live behavior. No script generates or checks them, and they have drifted before. Update them in the same change as the code they describe:

- `openapi.json`, `api-catalog`, `oauth-protected-resource`, `agent-skills/api-integration.md`, and `docs/api/` describe the R2 worker: its routes in `workers/r2-proxy/src/index.ts` and its URL `https://dream-forge-r2-proxy.jackg825.workers.dev`. That URL is also hardcoded in `app/src`, `functions/src`, and `wrangler.toml`; grep for it when it changes.
- `mcp/server-card.json` lists the WebMCP tools registered in `app/src/components/agent/WebMCPProvider.tsx`.
- `agent-skills/index.json` pins each skill `.md` with `"digest": "sha256:<hex>"`. After editing a skill file, replace `<hex>` with the hash printed by `shasum -a 256 <file>`.
- `firebase.json` hosting headers link to these paths, so a rename needs a matching header change.
