// Limits for the extraction pipeline. The signal weights are in score.ts. After changing either,
// run the corpus tests to see the effect on precision and recall.

export interface ExtractionConfig {
  /** Deliver only at or above this confidence. */
  threshold: number
  /** Older messages are ignored, so mail that arrived while the Mac was asleep causes no late notifications. */
  maxAgeMinutes: number
}

export const defaultConfig: ExtractionConfig = {
  threshold: 0.8,
  maxAgeMinutes: 10,
}
