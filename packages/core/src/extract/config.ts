// Stage weights and thresholds are data, not code: tuning is a config edit
// plus a corpus run, not a refactor (docs/ARCHITECTURE.md).

export interface ExtractionConfig {
  /** Deliver only above this confidence. */
  threshold: number
  /** Messages older than this are startup backlog, never delivered. */
  maxAgeMinutes: number
}

export const defaultConfig: ExtractionConfig = {
  threshold: 0.8,
  maxAgeMinutes: 10,
}
