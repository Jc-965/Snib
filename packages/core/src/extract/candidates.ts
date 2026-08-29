// Stage 3: find everything that could be a payload. Context windows travel
// with each candidate so the scorer never re-scans the message.
import type { Anchor } from './normalize.js'

export interface CodeCandidate {
  /** The value that would be delivered ("715830", "G-482913"). */
  value: string
  /** The text as it appeared ("715-830"), for prominence checks. */
  original: string
  /** How many digits the value contains. */
  digits: number
  /** Text surrounding the match, for scoring. */
  window: string
  /** Text within 30 chars either side, for the tight label bonus. */
  nearWindow: string
}

const WINDOW = 60
const NEAR = 30

// Groups of 2 to 4 digits joined by a consistent space or hyphen ("715-830",
// "227 519"). Longer runs (phone numbers, meeting IDs) exceed 8 total digits
// and are dropped.
const GROUPED = /(?<![\d-])\d{2,4}(?:([- ])\d{2,4}){1,3}(?![\d-])/g
// Plain digit runs, optionally letter-prefixed ("482913", "G-482913").
const PLAIN = /(?<![\dA-Za-z-])(?<![\d][,.])(?:[A-Za-z]-)?\d{4,8}(?!\d|[,.]\d|[A-Za-z])/g
// Letter-digit mixes of length 5 to 10 with at least two digits ("J2K9F").
const ALNUM = /(?<![A-Za-z0-9])(?=[A-Za-z0-9]{5,10}(?![A-Za-z0-9]))(?=(?:[A-Za-z]*\d){2})[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*(?![A-Za-z0-9])/g

interface Span {
  start: number
  end: number
  value: string
  original: string
}

export function codeCandidates(rawText: string): CodeCandidate[] {
  // A code never lives inside a URL: tokens in hrefs are the magic link's
  // business, and mailparser inlines URLs into derived plain text.
  const searchText = rawText.replace(/https?:\/\/\S+/g, (u) => ' '.repeat(u.length))
  const spans: Span[] = []

  for (const m of searchText.matchAll(GROUPED)) {
    const joined = m[0].replace(/[- ]/g, '')
    if (joined.length >= 4 && joined.length <= 8) {
      spans.push({ start: m.index, end: m.index + m[0].length, value: joined, original: m[0] })
    }
  }
  for (const m of searchText.matchAll(PLAIN)) {
    spans.push({ start: m.index, end: m.index + m[0].length, value: m[0], original: m[0] })
  }
  for (const m of searchText.matchAll(ALNUM)) {
    spans.push({ start: m.index, end: m.index + m[0].length, value: m[0], original: m[0] })
  }

  // Overlapping matches: keep the longest span.
  spans.sort((a, b) => a.start - b.start || b.end - a.end)
  const kept: Span[] = []
  for (const s of spans) {
    const last = kept[kept.length - 1]
    if (last && s.start < last.end) continue
    kept.push(s)
  }

  // Dedupe by value (a code often appears in both subject and body).
  const byValue = new Map<string, CodeCandidate>()
  for (const s of kept) {
    if (byValue.has(s.value)) continue
    byValue.set(s.value, {
      value: s.value,
      original: s.original,
      digits: s.value.replace(/\D/g, '').length,
      window: searchText.slice(Math.max(0, s.start - WINDOW), s.end + WINDOW),
      nearWindow: searchText.slice(Math.max(0, s.start - NEAR), s.end + NEAR),
    })
  }
  return [...byValue.values()]
}

export interface LinkCandidate {
  href: string
  label: string
}

// Links that are navigation or housekeeping, never a sign-in payload.
const FOOTER =
  /unsubscribe|preferen|manage|subscri|privacy|policy|about|help|support|notification|view (it|this|in)|browser|contact/i

export function linkCandidates(anchors: Anchor[]): LinkCandidate[] {
  return anchors.filter((a) => !FOOTER.test(a.label) && !FOOTER.test(a.href))
}
