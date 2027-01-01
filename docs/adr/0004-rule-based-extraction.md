# ADR-0004: Deterministic, rule-based extraction

Status: accepted, 2026-08-28

## Context

Finding the code in an email could be done with rules (regex plus scoring heuristics) or by asking a language model. Models handle unusual formats well, but they are slower, cost money, and would send inbox content to a third party.

## Decision

The extraction pipeline is deterministic: prefilter, normalize, generate candidates, score, gate (details in ARCHITECTURE.md). A language model could later be added as an optional fallback for emails in which the rules find nothing. It would be off by default, and its result would have to pass the same confidence limit. This fallback has not been built.

## Why

- **Privacy.** Snib promises that mail is processed only on your computer. Sending emails to a model provider by default would break that promise.
- **Determinism is testable.** A corpus of `.eml` fixtures with expected outcomes gives exact precision and recall numbers, and every regression is reproducible. LLM outputs drift.
- **The domain is narrow.** Code emails are formulaic (a short token near the word "code", visually prominent). Rules should therefore reach high precision.
- **Latency.** Rules run in milliseconds. A model call can take several seconds.

## Alternatives rejected

- **LLM-primary extraction:** maximal recall, minimal engineering, but breaks privacy, testability, and latency at once.
- **A small local model:** revisit if rule recall disappoints and llama.cpp-class models prove reliable at this. It would keep mail local, but it adds a large download and more memory use.

## Consequences

- Some exotic code formats will be missed. A missed code can still be found in the inbox, while a wrong one makes the app hard to trust.
- Every miss that someone reports becomes a sample email in the tests before a rule changes.
- The tests require 99% precision on the sample emails. If the rules can no longer reach it, this decision should be reviewed.
