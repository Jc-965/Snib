// Stage 1: cheap rejects before real work.
import type { Message } from '../model/index.js'
import type { ExtractionConfig } from './config.js'
import { KEYWORD } from './score.js'

export function prefilter(message: Message, config: ExtractionConfig, now: Date): boolean {
  const ageMinutes = (now.getTime() - message.receivedAt.getTime()) / 60_000
  if (ageMinutes > config.maxAgeMinutes) return false
  const haystack = `${message.subject}\n${message.text}\n${message.html ?? ''}`
  return KEYWORD.test(haystack)
}
