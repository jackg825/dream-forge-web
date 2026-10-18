---
paths:
  - "functions/src/config/**"
  - "functions/src/handlers/pipeline.ts"
  - "functions/src/handlers/users.ts"
  - "app/src/config/tiers.ts"
  - "app/src/config/styles.ts"
  - "app/src/types/styles.ts"
  - "app/src/types/index.ts"
  - "app/src/components/landing/PricingSection.tsx"
---
<!--
Claude-only layer: Codex reads AGENTS.md, never this file. Tuned for Claude Opus 5.5 / Sonnet 5.5;
loads only when Claude reads or edits a matching file.
-->

# Tier, style, and credit mirrors

`functions/` and `app/` keep separate copies of tier, style, and credit data with no shared import. The Functions copy enforces access and charges credits; the app copy only drives the UI. Change both sides in the same edit:

- Tiers: `TIER_FEATURES` and `ADMIN_ONLY_PROVIDERS` in `functions/src/config/tiers.ts` and `app/src/config/tiers.ts`. The WebMCP tool `dreamforge.get_pricing_summary` in `app/src/components/agent/WebMCPProvider.tsx` repeats the free and premium lists from `TIER_FEATURES` as display names.
- Styles: style IDs in `functions/src/config/styles.ts` and `app/src/types/styles.ts`. Only the Functions copy's `promptModifiers` reach Gemini; the ones in `app/src/config/styles.ts` are unused, despite that file's header comment.
- Credits: `PROVIDER_CREDIT_COSTS`, `PIPELINE_CREDITS`, and `GEMINI_MODEL_CREDITS` in `functions/src/handlers/pipeline.ts` set the charges. The UI shows `creditCost` from `PROVIDER_OPTIONS` and `GEMINI_MODEL_OPTIONS` in `app/src/types/index.ts`. Unused leftovers also hold credit numbers (`PIPELINE_CREDIT_COSTS` in `app/src/types/index.ts` and `functions/src/rodin/types.ts`, `TEXTURE_CREDIT_COST`, the `pipeline.credits.meshCost`/`textureCost` strings, and the unimported `ProcessingModeSelector`), so don't treat them as the source of truth.
- Welcome credits: `onUserCreate` and `claimWelcomeCredits` in `functions/src/handlers/users.ts` grant 3 credits. Both message files repeat the number in sign-up and pricing copy, and the free entry in `plans` in `app/src/components/landing/PricingSection.tsx` sets `credits: 3`.
