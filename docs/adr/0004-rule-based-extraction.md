# ADR-0004: Deterministic extraction, LLM only as an optional fallback

Status: accepted, 2026-08-28

## Context

Finding the code in an email could be done with rules (regex plus scoring heuristics) or by asking a language model. Models handle weird formats gracefully but are slow, cost money, and would ship inbox content to a third party.

## Decision

The extraction pipeline is deterministic: prefilter, normalize, generate candidates, score, gate (details in ARCHITECTURE.md). An LLM hook exists as an optional, off-by-default fallback that only runs when the rules found nothing, and its output goes through the same confidence gate.

## Why

- **Privacy is the product.** "Your mail never leaves your machine" is the headline guarantee, and a default LLM call would break it. An explicit opt-in with a clearly named setting preserves the guarantee for everyone else.
- **Determinism is testable.** A corpus of `.eml` fixtures with expected outcomes gives exact precision and recall numbers, and every regression is reproducible. LLM outputs drift.
- **The domain is narrow.** Code emails are formulaic (a short token near the word "code", visually prominent). Rules should reach high precision, and Phase 0 exists to verify that before any UI is built.
- **Latency.** Rules run in milliseconds. A model call adds seconds to a 5-second budget.

## Alternatives rejected

- **LLM-primary extraction:** maximal recall, minimal engineering, but breaks privacy, testability, and latency at once.
- **A small local model:** revisit if rule recall disappoints and llama.cpp-class models prove reliable at this. Best of both worlds on paper, an operational burden in practice (model download, RAM, upkeep).

## Consequences

- Some exotic code formats will be missed. The trade is accepted: a miss costs the user a trip to the inbox, a misfire costs trust.
- Every real-world miss becomes a fixture, so the rules improve on evidence rather than speculation.
- Phase 0's exit bar (99 percent precision on the corpus) is the empirical check on this decision. If rules cannot hit it, this ADR gets revisited before Phase 1.
