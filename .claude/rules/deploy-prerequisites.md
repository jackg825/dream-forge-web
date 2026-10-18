---
paths:
  - "firebase.json"
  - ".firebaserc"
  - "functions/package.json"
  - "functions/.env.example"
---
<!--
Claude-only layer: Codex reads AGENTS.md, never this file. Tuned for Claude Opus 5.5 / Sonnet 5.5;
loads only when Claude reads or edits a matching file.
-->

# Deploy prerequisites

Two deploy mistakes succeed without an error, and the README's Deployment section skips both checks:

- Hosting has no predeploy build and uploads `app/out` as it is. Build it in a checkout that has `app/.env.local`: `NEXT_PUBLIC_*` values are inlined at build time. Without them, `app/src/lib/firebase.ts` skips Firebase initialization and `NEXT_PUBLIC_STORAGE_BACKEND` falls back to `firebase`, with no build error.
- Functions read the 3D provider keys (Meshy, Tripo, Rodin, Tencent, HiTem3D) and settings such as `STORAGE_BACKEND` from `process.env` without declaring them as secrets, so a deploy takes them from the gitignored `functions/.env`, not Secret Manager. Fresh clones and worktrees lack that file, and `functions/.env.example` lists only `RODIN_API_KEY`. Deploy Functions only from a checkout that has it.
