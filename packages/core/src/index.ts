import type { ExtractionResult, Message, Payload } from './model/index.js'
import type { ExtractionConfig } from './extract/config.js'
import { defaultConfig } from './extract/config.js'
import { prefilter } from './extract/prefilter.js'
import { normalize } from './extract/normalize.js'
import { codeCandidates, linkCandidates } from './extract/candidates.js'
import { scoreCodes, scoreLinks } from './extract/score.js'

export type * from './model/index.js'
export type * from './ports/index.js'
export { createEngine } from './engine.js'
export type { Engine, EnginePorts } from './engine.js'
export { defaultConfig } from './extract/config.js'
export type { ExtractionConfig } from './extract/config.js'

/**
 * The pure pipeline: prefilter, normalize, generate candidates, score.
 * Returns every scored candidate; use deliverable() to apply the gate.
 */
export function extract(
  message: Message,
  config: ExtractionConfig = defaultConfig,
  now: Date = new Date(),
): ExtractionResult {
  if (!prefilter(message, config, now)) return { message, candidates: [] }

  const normalized = normalize(message)
  const candidates = [
    ...scoreCodes(codeCandidates(normalized.searchText), message.subject, normalized.prominent),
    ...scoreLinks(linkCandidates(normalized.anchors), message.subject),
  ].sort((a, b) => b.confidence - a.confidence)

  return { message, candidates }
}

/** The gate: the single payload worth delivering, or null to stay silent. */
export function deliverable(
  result: ExtractionResult,
  config: ExtractionConfig = defaultConfig,
): Payload | null {
  const top = result.candidates[0]
  return top && top.confidence >= config.threshold ? top.payload : null
}
