# 0015. Nova OpenAI-Compatible Provider with Hybrid Keys

Nova calls an external OpenAI-compatible chat/completions API instead of keyword matching. PlatformNovaKey is the SuperAdmin default; TenantNovaKey overrides when set. SubscriptionPlan `features_json.ai` plus monthly request quotas form NovaPlanGate. Missing credentials fail closed with `PROVIDER_NOT_CONFIGURED` rather than silently falling back to the old keyword bot. Chat uses tool-calling over tenant-scoped SQL/ops so financial numbers stay deterministic. OCR vision and voice NLU share the same NovaProvider in later delivery waves.

## Considered Options

1. Keep keyword engine and bolt LLM only as fallback — rejected; preserves the fake-AI failure mode for common prompts.
2. Free-form LLM without DB tools — rejected; risks hallucinated money and inventory figures.
3. Separate native adapters per vendor (Gemini/OpenAI/Ollama) — deferred; OpenAI-compatible protocol covers those endpoints via presets.

## Consequences

- SuperAdmin configures PlatformNovaKey; tenants may BYOK; plan feature `ai` must be true.
- Deterministic keyword chat path is removed from production chat once the provider is configured.
- Follow-up waves wire OCR vision and voice NLU to the same provider client.
