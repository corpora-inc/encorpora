"""Model backends. `make_backend({"backend": "claude-cli", "model": "sonnet", ...})`."""

from __future__ import annotations

from .base import (HANDLING, Backend, BackendError, HandlingRefused, Request, Response, Runner, Usage,
                   UsageLimitReached, handling_scope)

__all__ = ["Backend", "BackendError", "Request", "Response", "Runner", "Usage", "UsageLimitReached",
           "make_backend", "BACKENDS", "HANDLING", "HandlingRefused", "handling_scope"]

BACKENDS = ("claude-cli", "anthropic", "openai-compatible", "codex", "deterministic", "scripted")


def make_backend(cfg: dict) -> Backend:
    cfg = dict(cfg)
    kind = cfg.pop("backend")
    model = cfg.pop("model", None)
    for k in ("concurrency", "min_interval", "retries"):
        cfg.pop(k, None)
    on_prem = bool(cfg.pop("on_premises", False))
    if on_prem and kind in ("claude-cli", "anthropic", "codex"):
        raise SystemExit(f"backend {kind!r} is a hosted service: it cannot be marked on_premises")
    b = _make(kind, model, cfg)
    b.on_premises = on_prem or kind in ("deterministic", "scripted")   # no network: nothing leaves the machine
    return b


def _make(kind: str, model, cfg: dict) -> Backend:
    if kind == "claude-cli":
        from .claude_cli import ClaudeCliBackend
        return ClaudeCliBackend(model or "sonnet", **cfg)
    if kind == "anthropic":
        from .anthropic_api import AnthropicBackend
        return AnthropicBackend(model or "claude-sonnet-5-5", **cfg)
    if kind == "openai-compatible":
        from .openai_compat import OpenAICompatBackend
        return OpenAICompatBackend(model or "gpt-oss-120b", **cfg)
    if kind == "codex":
        from .codex import CodexBackend
        return CodexBackend(model or "default", **cfg)
    if kind == "deterministic":
        from .deterministic import DeterministicBackend
        return DeterministicBackend(model or "rules", **cfg)
    if kind == "scripted":
        from .deterministic import ScriptedBackend
        return ScriptedBackend(model or "script", **cfg)
    raise SystemExit(f"unknown backend {kind!r}; known: {', '.join(BACKENDS)}")
