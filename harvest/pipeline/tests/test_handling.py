"""A controlled manual never leaves for a hosted model: the backend layer refuses, whatever the caller."""

from __future__ import annotations

from pathlib import Path

import pytest

from harvest_pipeline.backends import (Backend, HandlingRefused, Request, Response, Runner, handling_scope,
                                       make_backend)

PROOF = Path(__file__).resolve().parents[3] / "maint" / "content" / "proof" / "corpus.yaml"


class Hosted(Backend):
    name = "hosted"

    def complete(self, req: Request) -> Response:
        return Response({"ok": True}, "hosted-model")


def _req(handling: str = "public") -> Request:
    return Request(system="s", prompt="a page of the manual", schema={"type": "object"}, handling=handling)


def test_controlled_content_is_refused_by_a_hosted_backend():
    b = Hosted("m")
    assert b.complete(_req()).output == {"ok": True}
    with pytest.raises(HandlingRefused):
        b.complete(_req("controlled"))
    with pytest.raises(HandlingRefused):                     # through the runner too, and never retried
        Runner(b, retries=3, sleep=lambda s: None).call(_req("controlled"))
    with handling_scope("controlled"):                       # the corpus being worked is controlled
        with pytest.raises(HandlingRefused):
            b.complete(_req())                               # even when the caller forgot to mark the request
        with handling_scope("public"):                       # an inner scope never relaxes an outer one
            with pytest.raises(HandlingRefused):
                b.complete(_req())


def test_on_premises_backends_may_read_controlled_content():
    b = Hosted("m")
    b.on_premises = True
    assert b.complete(_req("controlled")).output == {"ok": True}
    det = make_backend({"backend": "deterministic"})
    assert det.on_premises                                    # no network: nothing leaves the machine
    lab = make_backend({"backend": "openai-compatible", "model": "x", "base_url": "http://127.0.0.1:1/v1",
                        "on_premises": True})
    assert lab.on_premises
    assert not make_backend({"backend": "openai-compatible", "model": "x", "base_url": "http://127.0.0.1:1/v1"}).on_premises


def test_a_hosted_service_cannot_be_declared_on_premises():
    for kind in ("claude-cli", "anthropic", "codex"):
        with pytest.raises(SystemExit):
            make_backend({"backend": kind, "model": "m", "on_premises": True})


def test_unknown_handling_is_an_error():
    with pytest.raises(ValueError):
        Hosted("m").complete(_req("secret"))


def test_a_manual_source_without_handling_fails_the_build():
    from harvest_pipeline.corpus import load_corpus
    from harvest_pipeline.maint.build import corpus_handling, sources
    c = load_corpus(PROOF)
    assert corpus_handling(c) == "public"
    c.sources[0].handling = None
    assert corpus_handling(c) == "controlled"                # unknown is treated as the strict case
    with pytest.raises(SystemExit, match="handling"):
        sources(c, log=None)
